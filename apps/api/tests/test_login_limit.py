"""Tests for the limit on failed logins."""

from datetime import timedelta

import pytest
from httpx import ASGITransport, AsyncClient

from app.auth import login_limit
from app.auth.login_limit import MAX_PER_ACCOUNT, MAX_PER_CLIENT
from app.main import app

EMAIL = "owner@example.com"
PASSWORD = "right-password"


async def register(client: AsyncClient, email: str = EMAIL) -> None:
    user = {"email": email, "password": PASSWORD, "name": "Owner"}
    assert (await client.post("/api/v1/auth/register", json=user)).status_code == 201


async def login(client: AsyncClient, password: str, email: str = EMAIL) -> int:
    credentials = {"email": email, "password": password}
    return (await client.post("/api/v1/auth/login", json=credentials)).status_code


async def fail(client: AsyncClient, times: int, email: str = EMAIL) -> None:
    for _ in range(times):
        assert await login(client, "wrong", email) == 401


def from_address(address: str) -> AsyncClient:
    transport = ASGITransport(app=app, client=(address, 1234))
    return AsyncClient(transport=transport, base_url="http://test")


@pytest.mark.asyncio
async def test_even_the_right_password_is_refused_after_too_many_failures(
    anonymous_client: AsyncClient,
):
    await register(anonymous_client)
    await fail(anonymous_client, MAX_PER_CLIENT)
    assert await login(anonymous_client, PASSWORD) == 429
    # Another spelling of the address is the same account.
    assert await login(anonymous_client, "wrong", EMAIL.replace("owner", "OWNER")) == 429


@pytest.mark.asyncio
async def test_other_accounts_and_other_addresses_can_still_log_in(anonymous_client: AsyncClient):
    await register(anonymous_client)
    await register(anonymous_client, "other@example.com")
    await fail(anonymous_client, MAX_PER_CLIENT)
    assert await login(anonymous_client, PASSWORD, "other@example.com") == 200
    async with from_address("203.0.113.9") as elsewhere:
        assert await login(elsewhere, PASSWORD) == 200
    # That login does not lift the limit for the address that failed.
    assert await login(anonymous_client, PASSWORD) == 429


@pytest.mark.asyncio
async def test_a_successful_login_starts_the_count_again(anonymous_client: AsyncClient):
    await register(anonymous_client)
    for _ in range(2):
        await fail(anonymous_client, MAX_PER_CLIENT - 1)
        assert await login(anonymous_client, PASSWORD) == 200


@pytest.mark.asyncio
async def test_login_works_again_after_the_wait(
    anonymous_client: AsyncClient, monkeypatch: pytest.MonkeyPatch
):
    await register(anonymous_client)
    await fail(anonymous_client, MAX_PER_CLIENT)
    assert await login(anonymous_client, PASSWORD) == 429
    monkeypatch.setattr(login_limit, "WINDOW", timedelta(0))
    assert await login(anonymous_client, PASSWORD) == 200


@pytest.mark.asyncio
async def test_guessing_from_many_addresses_is_stopped(anonymous_client: AsyncClient):
    # Not registered, which must not show: the answers are the same as for an account.
    for number in range(MAX_PER_ACCOUNT // MAX_PER_CLIENT):
        async with from_address(f"203.0.113.{number}") as client:
            await fail(client, MAX_PER_CLIENT)
    assert await login(anonymous_client, "wrong") == 429
