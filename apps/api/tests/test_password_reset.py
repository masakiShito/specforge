"""Tests for setting a new password by a mailed link."""

from datetime import timedelta

import pytest
from httpx import AsyncClient

from app.auth import password_reset
from app.auth.login_limit import MAX_PER_CLIENT

EMAIL = "owner@example.com"
OLD = {"email": EMAIL, "password": "correct-horse-1"}
NEW = {"email": EMAIL, "password": "battery-staple-2"}


@pytest.fixture(autouse=True)
def no_wait(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(password_reset, "ANSWER_SECONDS", 0)


@pytest.fixture
def mails(monkeypatch: pytest.MonkeyPatch) -> list[tuple[str, str]]:
    """The mails sent, as address and body."""
    sent: list[tuple[str, str]] = []
    monkeypatch.setattr(
        password_reset, "send_mail", lambda to, _subject, body: sent.append((to, body))
    )
    return sent


async def ask(client: AsyncClient, email: str = EMAIL) -> None:
    response = await client.post("/api/v1/auth/password-reset", json={"email": email})
    assert (response.status_code, response.text) == (202, "null")


async def confirm(client: AsyncClient, body: str, password: str = NEW["password"]) -> int:
    token = body.split("/reset-password#")[1].split()[0]
    response = await client.post(
        "/api/v1/auth/password-reset/confirm", json={"token": token, "new_password": password}
    )
    return response.status_code


async def login(client: AsyncClient, credentials: dict) -> int:
    return (await client.post("/api/v1/auth/login", json=credentials)).status_code


@pytest.mark.asyncio
async def test_link_sets_a_new_password_once(client: AsyncClient, mails: list):
    await ask(client)
    await ask(client)
    [(to, first), (_, second)] = mails
    assert to == EMAIL
    assert await confirm(client, first, "short") == 422
    assert await confirm(client, first) == 204
    assert await confirm(client, first) == 400
    # The other link was for the forgotten password, too.
    assert await confirm(client, second) == 400
    assert await login(client, OLD) == 401
    assert await login(client, NEW) == 200


@pytest.mark.asyncio
async def test_new_password_ends_sessions(client: AsyncClient, mails: list):
    refresh = (await client.post("/api/v1/auth/login", json=OLD)).json()["refresh_token"]
    assert (await client.get("/api/v1/projects")).status_code == 200
    await ask(client)
    assert await confirm(client, mails[0][1]) == 204
    assert (await client.get("/api/v1/projects")).status_code == 401
    response = await client.post("/api/v1/auth/refresh", json={"refresh_token": refresh})
    assert response.status_code == 401


@pytest.mark.asyncio
async def test_new_password_lifts_the_login_limit(client: AsyncClient, mails: list):
    for _ in range(MAX_PER_CLIENT):
        await login(client, {**OLD, "password": "forgotten"})
    assert await login(client, OLD) == 429
    await ask(client)
    assert await confirm(client, mails[0][1]) == 204
    assert await login(client, NEW) == 200


@pytest.mark.asyncio
async def test_old_link_does_not_work(
    client: AsyncClient, mails: list, monkeypatch: pytest.MonkeyPatch
):
    await ask(client)
    monkeypatch.setattr(password_reset, "LIFETIME", timedelta(0))
    assert await confirm(client, mails[0][1]) == 400
    assert await login(client, OLD) == 200


@pytest.mark.asyncio
async def test_mail_goes_only_to_accounts_and_not_without_end(client: AsyncClient, mails: list):
    await ask(client, "nobody@example.com")
    assert mails == []
    for _ in range(password_reset.MAX_LINKS + 2):
        await ask(client)
    assert len(mails) == password_reset.MAX_LINKS
