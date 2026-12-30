"""Tests for API keys and what they allow."""

import pytest
from httpx import AsyncClient

from .conftest import sign_in
from .test_access import create_project, requests_for


async def issue_key(client: AsyncClient, can_write: bool) -> dict:
    response = await client.post("/api/v1/api-keys", json={"name": "AI", "can_write": can_write})
    assert response.status_code == 201, response.text
    return response.json()


def use_key(client: AsyncClient, key: str) -> None:
    client.headers["Authorization"] = f"Bearer {key}"


@pytest.mark.asyncio
async def test_key_is_shown_once_and_can_be_revoked(client: AsyncClient):
    session = client.headers["Authorization"]
    created = await issue_key(client, can_write=False)
    assert created["key"].startswith(created["prefix"])

    use_key(client, created["key"])
    assert (await client.get("/api/v1/api-keys/current")).json() == {"can_write": False}

    client.headers["Authorization"] = session
    [listed] = (await client.get("/api/v1/api-keys")).json()
    assert "key" not in listed
    assert listed["last_used_at"] is not None
    assert (await client.delete(f"/api/v1/api-keys/{created['id']}")).status_code == 204

    use_key(client, created["key"])
    assert (await client.get("/api/v1/projects")).status_code == 401


@pytest.mark.asyncio
async def test_read_only_key_changes_nothing(client: AsyncClient):
    ids = await create_project(client)
    use_key(client, (await issue_key(client, can_write=False))["key"])
    for method, path, body in requests_for(*ids):
        response = await client.request(method, path, json=body)
        assert response.status_code == (200 if method == "GET" else 403), f"{method} {path}"


@pytest.mark.asyncio
async def test_writing_key_cannot_delete(client: AsyncClient):
    project_id, document_id = await create_project(client)
    use_key(client, (await issue_key(client, can_write=True))["key"])
    path = f"/api/v1/documents/{document_id}"
    assert (await client.put(path, json={"title": "X"})).status_code == 200
    assert (await client.delete(path)).status_code == 403
    assert (await client.delete(f"/api/v1/projects/{project_id}")).status_code == 403


@pytest.mark.asyncio
async def test_key_does_not_reach_the_account(client: AsyncClient):
    created = await issue_key(client, can_write=True)
    use_key(client, created["key"])
    for method, path, body in [
        ("GET", "/api/v1/auth/me", None),
        ("GET", "/api/v1/api-keys", None),
        ("POST", "/api/v1/api-keys", {"name": "more", "can_write": True}),
        ("DELETE", f"/api/v1/api-keys/{created['id']}", None),
    ]:
        response = await client.request(method, path, json=body)
        assert response.status_code == 401, f"{method} {path}"


@pytest.mark.asyncio
async def test_key_sees_only_what_its_owner_sees(client: AsyncClient):
    project_id, _ = await create_project(client)
    session = client.headers["Authorization"]
    key = await issue_key(client, can_write=True)
    await sign_in(client, "other@example.com")
    assert (await client.delete(f"/api/v1/api-keys/{key['id']}")).status_code == 404

    other_key = await issue_key(client, can_write=True)
    use_key(client, other_key["key"])
    assert (await client.get(f"/api/v1/projects/{project_id}")).status_code == 404

    client.headers["Authorization"] = session
    assert len((await client.get("/api/v1/api-keys")).json()) == 1


@pytest.mark.asyncio
async def test_content_changes_keep_other_values(client: AsyncClient):
    _, document_id = await create_project(client)
    path = f"/api/v1/documents/{document_id}/content"
    first = await client.patch(path, json={"values": {"a/a": 1, "b/b": [1]}})
    second = await client.patch(path, json={"values": {"a/a": None}})
    assert second.json()["content"] == {"a/a": None, "b/b": [1]}
    assert second.json()["revision"] != first.json()["revision"]

    stale = {"values": {"b/b": []}, "base_revision": first.json()["revision"]}
    assert (await client.patch(path, json=stale)).status_code == 409
    fresh = {**stale, "base_revision": second.json()["revision"]}
    assert (await client.patch(path, json=fresh)).status_code == 200
