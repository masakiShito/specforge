"""Setting a new password by a link sent to the account's address."""

import asyncio
import hashlib
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.ext.asyncio import AsyncSession

from ..db import get_db
from ..hosting import web_address
from ..mail import send_mail
from ..models import PasswordReset
from ..repositories import LoginAttemptRepository, PasswordResetRepository, UserRepository
from .password import hash_password

LIFETIME = timedelta(hours=1)
# Within one lifetime, so that nobody can fill someone else's mailbox.
MAX_LINKS = 3
# Every answer takes at least this long, about what sending takes.
ANSWER_SECONDS = 3.0

SUBJECT = "パスワードの再設定"
BODY = """\
SpecForgeのパスワードを再設定する申し込みがありました。
次のリンクを開いて、新しいパスワードを決めてください。

{link}

リンクは1時間だけ、1回だけ使えます。
心当たりがなければ、このメールは無視してください。パスワードは変わりません。
"""

router = APIRouter(prefix="/api/v1/auth/password-reset", tags=["auth"])


class ResetRequest(BaseModel):
    """Request model for asking for a reset link."""
    email: EmailStr = Field(..., description="Address of the account")


class ResetConfirm(BaseModel):
    """Request model for setting a new password."""
    token: str = Field(..., description="Token from the link")
    new_password: str = Field(..., min_length=8, description="New password (min 8 characters)")


def hash_token(token: str) -> str:
    """Tokens are long random strings, so a plain hash cannot be reversed by guessing."""
    return hashlib.sha256(token.encode()).hexdigest()


def reset_link(token: str) -> str:
    """The token goes after '#', which browsers do not send to any server."""
    return f"{web_address()}/reset-password#{token}"


@router.post("", status_code=status.HTTP_202_ACCEPTED)
async def request_reset(
    data: ResetRequest,
    db: AsyncSession = Depends(get_db),
) -> None:
    """
    Send a reset link, if the address has an account.

    Neither the answer nor the time it takes tells whether it has. The mail goes out
    before the answer, because Vercel may pause the function right after it.
    """
    await asyncio.gather(send_link(data.email, db), asyncio.sleep(ANSWER_SECONDS))


async def send_link(email: str, db: AsyncSession) -> None:
    """Mail a new link to the account with this address, unless it has had enough."""
    user = await UserRepository(db).get_by_email(email)
    if user is None or not user.is_active:
        return

    resets = PasswordResetRepository(db)
    now = datetime.now(timezone.utc)
    await resets.delete_before(now - LIFETIME)
    if await resets.count(user.id) >= MAX_LINKS:
        return
    token = secrets.token_urlsafe(32)
    await resets.create(
        PasswordReset(user_id=user.id, token_hash=hash_token(token), created_at=now)
    )
    # The link has to work by the time the mail arrives.
    await db.commit()
    await asyncio.to_thread(send_mail, user.email, SUBJECT, BODY.format(link=reset_link(token)))


@router.post("/confirm", status_code=status.HTTP_204_NO_CONTENT)
async def confirm_reset(data: ResetConfirm, db: AsyncSession = Depends(get_db)) -> None:
    """Set a new password. Signs the account out everywhere; API keys keep working."""
    resets = PasswordResetRepository(db)
    await resets.delete_before(datetime.now(timezone.utc) - LIFETIME)
    user_id = await resets.take(hash_token(data.token))
    users = UserRepository(db)
    user = await users.get_by_id(user_id) if user_id else None
    if user is None or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired reset link",
        )

    await resets.delete_by_user(user.id)
    user.hashed_password = hash_password(data.new_password)
    await users.update(user)
    # Whoever forgot the password has likely just failed too often to log in.
    await LoginAttemptRepository(db).delete_for_account(user.email.lower())
