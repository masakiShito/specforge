"""Password reset repository for database operations."""

from datetime import datetime

from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from ..models.password_reset import PasswordReset


class PasswordResetRepository:
    """Repository for PasswordReset database operations."""

    def __init__(self, session: AsyncSession):
        self.session = session

    async def create(self, reset: PasswordReset) -> None:
        """Store a new link."""
        self.session.add(reset)
        await self.session.flush()

    async def count(self, user_id: str) -> int:
        """Count a user's links."""
        result = await self.session.execute(
            select(func.count()).where(PasswordReset.user_id == user_id)
        )
        return result.scalar_one()

    async def take(self, token_hash: str) -> str | None:
        """Use up a link and tell whose it was. Only one of two simultaneous uses gets it."""
        result = await self.session.execute(
            delete(PasswordReset)
            .where(PasswordReset.token_hash == token_hash)
            .returning(PasswordReset.user_id)
            .execution_options(synchronize_session=False)
        )
        return result.scalar_one_or_none()

    async def delete_by_user(self, user_id: str) -> None:
        """Delete all of a user's links."""
        await self._delete_where(PasswordReset.user_id == user_id)

    async def delete_before(self, time: datetime) -> None:
        """Delete the links made before a time."""
        await self._delete_where(PasswordReset.created_at < time)

    async def _delete_where(self, condition) -> None:
        await self.session.execute(
            delete(PasswordReset)
            .where(condition)
            .execution_options(synchronize_session=False)
        )
