"""Authentication routes for SpecForge API."""

import os
import secrets
from typing import Annotated
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.ext.asyncio import AsyncSession

from ..db import get_db
from ..hosting import client_address
from ..models import User
from ..repositories import UserRepository
from .jwt import verify_token
from .login_limit import LoginLimit
from .password import hash_password, verify_password
from .dependencies import get_current_active_user
from .sessions import create_session, is_current


router = APIRouter(prefix="/api/v1/auth", tags=["auth"])


# ---------------------------------------------------------------------------
# Request/Response Models
# ---------------------------------------------------------------------------

class UserRegister(BaseModel):
    """Request model for user registration."""
    email: EmailStr = Field(..., description="User email address")
    password: str = Field(..., min_length=8, description="User password (min 8 characters)")
    name: str = Field(..., min_length=1, max_length=100, description="User display name")
    invite_code: str = Field(default="", description="Needed when INVITE_CODE is set")


class RegistrationInfo(BaseModel):
    """Response model for how to register."""
    invite_required: bool = Field(..., description="Whether an invite code is needed")


class UserLogin(BaseModel):
    """Request model for user login."""
    email: EmailStr = Field(..., description="User email address")
    password: str = Field(..., description="User password")


class TokenResponse(BaseModel):
    """Response model for authentication tokens."""
    access_token: str = Field(..., description="JWT access token")
    refresh_token: str = Field(..., description="JWT refresh token")
    token_type: str = Field(default="bearer", description="Token type")


class TokenRefresh(BaseModel):
    """Request model for token refresh."""
    refresh_token: str = Field(..., description="JWT refresh token")


class UserResponse(BaseModel):
    """Response model for user data."""
    id: str = Field(..., description="User identifier")
    email: str = Field(..., description="User email address")
    name: str = Field(..., description="User display name")
    is_active: bool = Field(..., description="Whether user is active")

    class Config:
        from_attributes = True


class PasswordChange(BaseModel):
    """Request model for password change."""
    current_password: str = Field(..., description="Current password")
    new_password: str = Field(..., min_length=8, description="New password (min 8 characters)")


class MessageResponse(BaseModel):
    """Generic message response."""
    message: str = Field(..., description="Response message")


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------

def get_invite_code() -> str:
    """The code that lets people register. Empty when anyone may."""
    return os.getenv("INVITE_CODE", "").strip()


@router.get("/registration", response_model=RegistrationInfo)
async def registration_info() -> RegistrationInfo:
    """Tell the registration form whether to ask for an invite code."""
    return RegistrationInfo(invite_required=bool(get_invite_code()))


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
async def register(
    user_data: UserRegister,
    db: AsyncSession = Depends(get_db),
) -> UserResponse:
    """
    Register a new user.

    Creates a new user account with the provided email, password, and name.
    Returns the created user data.
    """
    # First, so that only invited people can learn which addresses have an account.
    invite_code = get_invite_code()
    if invite_code and not secrets.compare_digest(
        user_data.invite_code.strip().encode(), invite_code.encode()
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid invite code",
        )

    repo = UserRepository(db)

    # Check if email already exists
    if await repo.email_exists(user_data.email):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email already registered",
        )

    # Create new user
    user = User(
        id=str(uuid4()),
        email=user_data.email,
        hashed_password=hash_password(user_data.password),
        name=user_data.name,
    )
    user = await repo.create(user)

    return UserResponse(
        id=user.id,
        email=user.email,
        name=user.name,
        is_active=user.is_active,
    )


@router.post("/login", response_model=TokenResponse)
async def login(
    request: Request,
    credentials: UserLogin,
    db: AsyncSession = Depends(get_db),
) -> TokenResponse:
    """
    Login with email and password.

    Returns access and refresh tokens if credentials are valid.
    Refused for a while after too many failures.
    """
    limit = LoginLimit(db, credentials.email, client_address(request))
    await limit.check()

    repo = UserRepository(db)

    # Find user by email
    user = await repo.get_by_email(credentials.email)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    # Verify password
    if not verify_password(credentials.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    await limit.clear()

    # Check if user is active
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is disabled",
        )

    # Create tokens
    access_token, refresh_token = create_session(user)

    return TokenResponse(
        access_token=access_token,
        refresh_token=refresh_token,
    )


@router.post("/refresh", response_model=TokenResponse)
async def refresh_token(
    token_data: TokenRefresh,
    db: AsyncSession = Depends(get_db),
) -> TokenResponse:
    """
    Refresh access token using refresh token.

    Returns new access and refresh tokens if refresh token is valid.
    """
    # Verify refresh token
    payload = verify_token(token_data.refresh_token, token_type="refresh")
    if payload is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid refresh token",
        )

    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid refresh token",
        )

    # Verify user still exists and is active
    repo = UserRepository(db)
    user = await repo.get_by_id(user_id)
    if not user or not user.is_active or not is_current(payload, user):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found or disabled",
        )

    # Create new tokens
    access_token, refresh_token = create_session(user)

    return TokenResponse(
        access_token=access_token,
        refresh_token=refresh_token,
    )


@router.get("/me", response_model=UserResponse)
async def get_current_user_info(
    current_user: Annotated[User, Depends(get_current_active_user)],
) -> UserResponse:
    """
    Get current authenticated user information.
    """
    return UserResponse(
        id=current_user.id,
        email=current_user.email,
        name=current_user.name,
        is_active=current_user.is_active,
    )


@router.put("/me", response_model=UserResponse)
async def update_current_user(
    user_data: BaseModel,
    current_user: Annotated[User, Depends(get_current_active_user)],
    db: AsyncSession = Depends(get_db),
) -> UserResponse:
    """
    Update current user information.
    """
    repo = UserRepository(db)

    # Update user fields if provided
    update_data = user_data.model_dump(exclude_unset=True)
    if "name" in update_data:
        current_user.name = update_data["name"]

    current_user = await repo.update(current_user)

    return UserResponse(
        id=current_user.id,
        email=current_user.email,
        name=current_user.name,
        is_active=current_user.is_active,
    )


@router.post("/change-password", response_model=MessageResponse)
async def change_password(
    password_data: PasswordChange,
    current_user: Annotated[User, Depends(get_current_active_user)],
    db: AsyncSession = Depends(get_db),
) -> MessageResponse:
    """
    Change current user's password. Signs the account out everywhere.
    """
    # Verify current password
    if not verify_password(password_data.current_password, current_user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid current password",
        )

    # Update password
    repo = UserRepository(db)
    current_user.hashed_password = hash_password(password_data.new_password)
    await repo.update(current_user)

    return MessageResponse(message="Password changed successfully")
