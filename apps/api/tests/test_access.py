"""Tests for who can reach which project."""

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Project

from .conftest import sign_in


async def create_project(client: AsyncClient, key: str = "p") -> tuple[str, str]:
    project = await client.post("/api/v1/projects", json={"title": "P", "key": key})
    project_id = project.json()["id"]
    document = await client.post(
        f"/api/v1/projects/{project_id}/documents",
        json={"title": "D", "key": "d", "kind": "screen-spec"},
    )
    return project_id, document.json()["id"]


def requests_for(project_id: str, document_id: str):
    project = f"/api/v1/projects/{project_id}"
    document = f"/api/v1/documents/{document_id}"
    new_document = {"title": "X", "key": "x", "kind": "api-spec"}
    return [
        ("GET", project, None),
        ("PUT", project, {"title": "X"}),
        ("GET", f"{project}/documents", None),
        ("POST", f"{project}/documents", new_document),
        ("PUT", f"{project}/document-order", {"document_ids": [document_id]}),
        ("PATCH", f"{project}/documents/{document_id}/reorder", {"new_order": 0}),
        ("POST", f"{project}/validate", None),
        ("PATCH", f"{document}/content", {"values": {}}),
        ("GET", document, None),
        ("PUT", document, {"title": "X"}),
        ("DELETE", document, None),
        ("DELETE", project, None),
    ]


@pytest.mark.asyncio
async def test_signed_out_requests_are_refused(client: AsyncClient):
    ids = await create_project(client)
    del client.headers["Authorization"]
    for method, path, body in [("GET", "/api/v1/projects", None), *requests_for(*ids)]:
        response = await client.request(method, path, json=body)
        assert response.status_code in (401, 403), f"{method} {path}"


@pytest.mark.asyncio
async def test_another_user_cannot_see_or_change_a_project(client: AsyncClient):
    ids = await create_project(client)
    owner = client.headers["Authorization"]
    await sign_in(client, "other@example.com")
    assert (await client.get("/api/v1/projects")).json() == []
    for method, path, body in requests_for(*ids):
        response = await client.request(method, path, json=body)
        assert response.status_code == 404, f"{method} {path}"

    client.headers["Authorization"] = owner
    project = (await client.get(f"/api/v1/projects/{ids[0]}")).json()
    assert [document["title"] for document in project["documents"]] == ["D"]


@pytest.mark.asyncio
async def test_projects_without_an_owner_stay_reachable(
    client: AsyncClient, db_session: AsyncSession
):
    project = Project(title="Old", key="old")
    db_session.add(project)
    await db_session.commit()
    assert [item["title"] for item in (await client.get("/api/v1/projects")).json()] == ["Old"]
    assert (await client.get(f"/api/v1/projects/{project.id}")).status_code == 200


@pytest.mark.asyncio
async def test_document_order_is_saved_and_checked(client: AsyncClient):
    project_id, first = await create_project(client)
    response = await client.post(
        f"/api/v1/projects/{project_id}/documents",
        json={"title": "E", "key": "e", "kind": "screen-spec"},
    )
    second = response.json()["id"]
    path = f"/api/v1/projects/{project_id}/document-order"

    assert (await client.put(path, json={"document_ids": [second, first]})).status_code == 200
    project = (await client.get(f"/api/v1/projects/{project_id}")).json()
    assert [document["id"] for document in project["documents"]] == [second, first]
    assert (await client.put(path, json={"document_ids": [first]})).status_code == 409


@pytest.mark.asyncio
async def test_new_documents_go_to_the_end(client: AsyncClient):
    project_id, _ = await create_project(client)
    orders = []
    for key in ("e", "f"):
        response = await client.post(
            f"/api/v1/projects/{project_id}/documents",
            json={"title": key, "key": key, "kind": "screen-spec"},
        )
        orders.append(response.json()["order"])
    assert orders == [1, 2]
