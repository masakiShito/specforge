"""Tests for running on Vercel with a hosted database, and for invite-only registration."""

import pytest
from httpx import AsyncClient

from app.auth.login_limit import MAX_PER_CLIENT
from app.auth.password_reset import reset_link
from app.db.database import for_asyncpg

LOGIN = {"email": "owner@example.com", "password": "wrong-password"}


async def fail_from(client: AsyncClient, address: str) -> int:
    headers = {"x-vercel-forwarded-for": address}
    return (await client.post("/api/v1/auth/login", json=LOGIN, headers=headers)).status_code


@pytest.mark.asyncio
async def test_login_limit_tells_clients_apart_on_vercel(
    client: AsyncClient, monkeypatch: pytest.MonkeyPatch
):
    monkeypatch.setenv("VERCEL", "1")
    for _ in range(MAX_PER_CLIENT):
        assert await fail_from(client, "203.0.113.1") == 401
    assert await fail_from(client, "203.0.113.1") == 429
    assert await fail_from(client, "203.0.113.2") == 401


@pytest.mark.asyncio
async def test_elsewhere_the_header_does_not_get_around_the_limit(client: AsyncClient):
    for number in range(MAX_PER_CLIENT):
        assert await fail_from(client, f"203.0.113.{number}") == 401
    assert await fail_from(client, "203.0.113.99") == 429


def test_database_address_as_neon_shows_it():
    url = for_asyncpg(
        "postgresql://u:p%40ss@ep-x-pooler.ap-southeast-1.aws.neon.tech/neondb"
        "?sslmode=require&channel_binding=require"
    )
    assert url.render_as_string(hide_password=False) == (
        "postgresql+asyncpg://u:p%40ss@ep-x-pooler.ap-southeast-1.aws.neon.tech/neondb?ssl=require"
    )


def test_links_lead_to_the_public_address(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.delenv("WEB_URL", raising=False)
    monkeypatch.setenv("VERCEL_PROJECT_PRODUCTION_URL", "specforge.vercel.app")
    assert reset_link("t") == "https://specforge.vercel.app/reset-password#t"
    monkeypatch.setenv("WEB_URL", "https://example.com/")
    assert reset_link("t") == "https://example.com/reset-password#t"


@pytest.mark.asyncio
async def test_invite_code(anonymous_client: AsyncClient, monkeypatch: pytest.MonkeyPatch):
    async def register(**extra: str) -> int:
        user = {"email": "new@example.com", "password": "correct-horse-1", "name": "New"}
        response = await anonymous_client.post("/api/v1/auth/register", json={**user, **extra})
        return response.status_code

    info = "/api/v1/auth/registration"
    monkeypatch.delenv("INVITE_CODE", raising=False)
    assert (await anonymous_client.get(info)).json() == {"invite_required": False}
    monkeypatch.setenv("INVITE_CODE", "ひみつ-123")
    assert (await anonymous_client.get(info)).json() == {"invite_required": True}
    assert await register() == 403
    assert await register(invite_code="wrong") == 403
    assert await register(invite_code=" ひみつ-123 ") == 201
