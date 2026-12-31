"""Login attempt repository for database operations."""

from datetime import datetime

from sqlalchemy import case, delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from ..models.login_attempt import LoginAttempt


class LoginAttemptRepository:
    """
    Repository for LoginAttempt database operations.

    Writes are committed at once: a refused login rolls its session back, and
    logins sent at the same moment have to see each other.
    """

    def __init__(self, session: AsyncSession):
        self.session = session

    async def add(self, email: str, client: str, now: datetime) -> LoginAttempt:
        """Record an attempt."""
        attempt = LoginAttempt(email=email, client=client, created_at=now)
        self.session.add(attempt)
        await self.session.commit()
        return attempt

    async def count(self, email: str, client: str) -> tuple[int, int]:
        """Count the attempts on an account: from one address, and from all of them."""
        result = await self.session.execute(
            select(
                func.count(case((LoginAttempt.client == client, 1))),
                func.count(),
            ).where(LoginAttempt.email == email)
        )
        from_client, from_all = result.one()
        return from_client, from_all

    async def delete(self, attempt_id: str) -> None:
        """Delete one attempt."""
        await self._delete_where(LoginAttempt.id == attempt_id)

    async def delete_for(self, email: str, client: str) -> None:
        """Delete the attempts on an account from one address."""
        await self._delete_where(LoginAttempt.email == email, LoginAttempt.client == client)

    async def delete_for_account(self, email: str) -> None:
        """Delete the attempts on an account from every address."""
        await self._delete_where(LoginAttempt.email == email)

    async def delete_before(self, time: datetime) -> None:
        """Delete the attempts made before a time, on any account."""
        await self._delete_where(LoginAttempt.created_at < time)

    async def _delete_where(self, *conditions) -> None:
        await self.session.execute(
            delete(LoginAttempt)
            .where(*conditions)
            .execution_options(synchronize_session=False)
        )
        await self.session.commit()
