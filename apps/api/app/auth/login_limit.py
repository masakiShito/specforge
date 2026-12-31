"""Limit on failed logins, so that passwords cannot be guessed by trying many."""

from datetime import datetime, timedelta, timezone

from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from ..repositories import LoginAttemptRepository

WINDOW = timedelta(minutes=15)
MAX_PER_CLIENT = 5
# Higher, so that a stranger failing on purpose does not easily lock the owner out,
# but still a stop to guessing from many addresses.
MAX_PER_ACCOUNT = 50


class LoginLimit:
    """
    The limit as it applies to one login.

    It works the same for unregistered addresses, so it does not tell which ones
    have an account.
    """

    def __init__(self, db: AsyncSession, email: str, client: str):
        self.attempts = LoginAttemptRepository(db)
        self.email = email.lower()
        self.client = client

    async def check(self) -> None:
        """
        Refuse the login if too many have failed. Call before checking the password.

        The attempt is recorded first and counts as failed until `clear`, so
        sending many at the same moment does not get around the limit.
        """
        now = datetime.now(timezone.utc)
        await self.attempts.delete_before(now - WINDOW)
        attempt = await self.attempts.add(self.email, self.client, now)
        from_client, from_all = await self.attempts.count(self.email, self.client)
        if from_client > MAX_PER_CLIENT or from_all > MAX_PER_ACCOUNT:
            # A refused attempt must not make the wait longer.
            await self.attempts.delete(attempt.id)
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many failed logins. Try again later",
                headers={"Retry-After": str(int(WINDOW.total_seconds()))},
            )

    async def clear(self) -> None:
        """Forget the failures from this address. Call when the password was right."""
        await self.attempts.delete_for(self.email, self.client)
