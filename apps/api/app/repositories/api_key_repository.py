"""API key repository for database operations."""

from datetime import datetime, timedelta, timezone
from typing import Sequence

from sqlalchemy import delete, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from ..models.api_key import ApiKey

# "Last used" is shown to people, so it need not be written on every request.
LAST_USED_PRECISION = timedelta(minutes=1)


class ApiKeyRepository:
    """Repository for ApiKey database operations."""

    def __init__(self, session: AsyncSession):
        self.session = session

    async def create(self, api_key: ApiKey) -> ApiKey:
        """Store a new key."""
        self.session.add(api_key)
        await self.session.flush()
        await self.session.refresh(api_key)
        return api_key

    async def get_by_hash(self, key_hash: str) -> ApiKey | None:
        """Find the key that a request was sent with."""
        result = await self.session.execute(select(ApiKey).where(ApiKey.key_hash == key_hash))
        return result.scalar_one_or_none()

    async def get_by_user(self, user_id: str) -> Sequence[ApiKey]:
        """List a user's keys, newest first."""
        result = await self.session.execute(
            select(ApiKey).where(ApiKey.user_id == user_id).order_by(ApiKey.created_at.desc())
        )
        return result.scalars().all()

    async def touch(self, key_id: str) -> None:
        """Record that a key was used."""
        now = datetime.now(timezone.utc)
        await self.session.execute(
            update(ApiKey)
            .where(ApiKey.id == key_id)
            .where(
                or_(
                    ApiKey.last_used_at.is_(None),
                    ApiKey.last_used_at < now - LAST_USED_PRECISION,
                )
            )
            .values(last_used_at=now)
            .execution_options(synchronize_session=False)
        )

    async def delete(self, key_id: str, user_id: str) -> bool:
        """Delete one of a user's own keys."""
        result = await self.session.execute(
            delete(ApiKey).where(ApiKey.id == key_id).where(ApiKey.user_id == user_id)
        )
        return result.rowcount > 0
