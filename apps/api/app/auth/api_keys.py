"""API keys: how tools such as an MCP client sign in on a user's behalf."""

import hashlib
import secrets
from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from ..db import get_db
from ..models import ApiKey, User
from ..repositories import ApiKeyRepository, UserRepository
from .dependencies import get_current_active_user, get_current_user, security

KEY_PREFIX = "sfk_"
SHOWN_CHARACTERS = 8

router = APIRouter(prefix="/api/v1/api-keys", tags=["api-keys"])


def hash_key(key: str) -> str:
    """Keys are long random strings, so a plain hash cannot be reversed by guessing."""
    return hashlib.sha256(key.encode()).hexdigest()


async def get_api_key(
    credentials: Annotated[HTTPAuthorizationCredentials, Depends(security)],
    db: AsyncSession = Depends(get_db),
) -> ApiKey | None:
    """The key a request was sent with. None when it was sent by a signed-in browser."""
    if not credentials.credentials.startswith(KEY_PREFIX):
        return None
    repo = ApiKeyRepository(db)
    api_key = await repo.get_by_hash(hash_key(credentials.credentials))
    if api_key is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid API key",
            headers={"WWW-Authenticate": "Bearer"},
        )
    await repo.touch(api_key.id)
    return api_key


async def get_project_user(
    request: Request,
    credentials: Annotated[HTTPAuthorizationCredentials, Depends(security)],
    api_key: Annotated[ApiKey | None, Depends(get_api_key)],
    db: AsyncSession = Depends(get_db),
) -> User:
    """
    The user behind a request for projects and documents, from a browser or a key.

    Only these routes accept keys. A key can never delete, manage keys or touch
    the account, so what a tool does with one can be put right by its owner.
    """
    if api_key is None:
        return await get_current_active_user(await get_current_user(credentials, db))

    user = await UserRepository(db).get_by_id(api_key.user_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid API key")
    await get_current_active_user(user)
    if request.method == "DELETE":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="API keys cannot delete",
        )
    if request.method != "GET" and not api_key.can_write:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This API key is read-only",
        )
    return user


# ---------------------------------------------------------------------------
# Request/Response Models
# ---------------------------------------------------------------------------

class ApiKeyCreate(BaseModel):
    """Request model for issuing a key."""
    name: str = Field(..., min_length=1, max_length=100, description="What the key is for")
    can_write: bool = Field(default=False, description="Whether the key may change documents")


class ApiKeyResponse(BaseModel):
    """A key as listed. The key itself is never shown again."""
    id: str
    name: str
    prefix: str
    can_write: bool
    created_at: datetime
    last_used_at: datetime | None

    class Config:
        from_attributes = True


class ApiKeyCreated(ApiKeyResponse):
    """A key that was just issued, with the only copy of its value."""
    key: str


class ApiKeyIdentity(BaseModel):
    """What a key allows, for the tool that holds it."""
    can_write: bool


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------

@router.get("/current", response_model=ApiKeyIdentity)
async def read_current_key(
    api_key: Annotated[ApiKey | None, Depends(get_api_key)],
    _user: Annotated[User, Depends(get_project_user)],
) -> ApiKeyIdentity:
    """Tell a tool whether its key works and what it allows."""
    if api_key is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid API key")
    return ApiKeyIdentity(can_write=api_key.can_write)


@router.get("", response_model=list[ApiKeyResponse])
async def list_api_keys(
    user: Annotated[User, Depends(get_current_active_user)],
    db: AsyncSession = Depends(get_db),
) -> list[ApiKeyResponse]:
    """List the user's keys."""
    keys = await ApiKeyRepository(db).get_by_user(user.id)
    return [ApiKeyResponse.model_validate(key) for key in keys]


@router.post("", response_model=ApiKeyCreated, status_code=status.HTTP_201_CREATED)
async def create_api_key(
    data: ApiKeyCreate,
    user: Annotated[User, Depends(get_current_active_user)],
    db: AsyncSession = Depends(get_db),
) -> ApiKeyCreated:
    """Issue a key. Its value is returned here and cannot be read again."""
    key = KEY_PREFIX + secrets.token_urlsafe(32)
    api_key = await ApiKeyRepository(db).create(
        ApiKey(
            user_id=user.id,
            name=data.name,
            prefix=key[:SHOWN_CHARACTERS],
            key_hash=hash_key(key),
            can_write=data.can_write,
        )
    )
    return ApiKeyCreated(**ApiKeyResponse.model_validate(api_key).model_dump(), key=key)


@router.delete("/{key_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_api_key(
    key_id: str,
    user: Annotated[User, Depends(get_current_active_user)],
    db: AsyncSession = Depends(get_db),
) -> None:
    """Revoke a key. Tools using it are refused from the next request."""
    if not await ApiKeyRepository(db).delete(key_id, user.id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="API key not found")
