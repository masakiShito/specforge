"""Database configuration and session management."""

import os
from typing import AsyncGenerator

from sqlalchemy import URL, NullPool, make_url
from sqlalchemy.ext.asyncio import (
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import DeclarativeBase

from ..hosting import on_vercel


class Base(DeclarativeBase):
    """Base class for SQLAlchemy models."""
    pass


def for_asyncpg(database_url: str) -> URL:
    """Accept the address as database services show it, which is written for libpq."""
    url = make_url(database_url.replace("postgres://", "postgresql://", 1))
    if url.drivername != "postgresql":
        return url
    query = dict(url.query)
    # asyncpg calls it "ssl", and has no channel binding.
    query.pop("channel_binding", None)
    if sslmode := query.pop("sslmode", None):
        query["ssl"] = sslmode
    return url.set(drivername="postgresql+asyncpg", query=query)


def get_database_url() -> str | URL:
    """Get database URL from environment variables."""
    # Try to get the full DATABASE_URL first
    database_url = os.getenv("DATABASE_URL")
    if database_url:
        return for_asyncpg(database_url)

    # Build URL from individual components
    host = os.getenv("DB_HOST", "localhost")
    port = os.getenv("DB_PORT", "5432")
    user = os.getenv("DB_USER", "postgres")
    password = os.getenv("DB_PASSWORD", "postgres")
    database = os.getenv("DB_NAME", "specforge")

    return f"postgresql+asyncpg://{user}:{password}@{host}:{port}/{database}"


# Vercel pauses idle functions, which breaks the connections they hold. There the
# database service pools them instead (Neon: the address with "-pooler").
POOL = (
    {"poolclass": NullPool}
    if on_vercel()
    else {"pool_pre_ping": True, "pool_size": 5, "max_overflow": 10}
)

# Create async engine
engine = create_async_engine(
    get_database_url(),
    echo=os.getenv("DB_ECHO", "false").lower() == "true",
    **POOL,
)

# Create async session maker
async_session_maker = async_sessionmaker(
    engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autocommit=False,
    autoflush=False,
)


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """
    Dependency that provides a database session.

    Usage:
        @app.get("/items")
        async def get_items(db: AsyncSession = Depends(get_db)):
            ...
    """
    async with async_session_maker() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise


async def init_db() -> None:
    """Initialize the database, creating all tables."""
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)


async def close_db() -> None:
    """Close the database connection pool."""
    await engine.dispose()
