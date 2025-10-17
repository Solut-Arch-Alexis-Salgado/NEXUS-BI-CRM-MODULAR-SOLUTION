from __future__ import annotations

from datetime import datetime, timezone

import pytest
from fastapi import status

from prisma.enums import PipelineType

from app.models.pipeline_domain import MembershipRequest


def _seed_contact(prisma_stub, contact_id: str) -> None:
    prisma_stub.contact.seed(
        contact_id,
        {
            "id": contact_id,
            "firstName": "Luca",
            "lastName": "Rossi",
            "email": "luca.rossi@example.com",
            "ownerId": "usr_123",
            "clientType": "NEGOZIANTE",
            "isActive": False,
            "deletedAt": datetime.now(timezone.utc),
        },
    )


def _get_histories_for(prisma_stub, contact_id: str):
    return [
        history
        for history in prisma_stub.pipelinehistory._data.values()
        if history.get("contactId") == contact_id
    ]


def test_create_membership_sets_state_and_writes_history(client, prisma_stub):
    contact_id = "ct_12345"
    _seed_contact(prisma_stub, contact_id)

    payload = {
        "pipeline": "PUSH",
        "stage": "QUALIFICATI",
        "extras": {
            "owner_id": "usr_123",
            "owner_name": "Giulia Bianchi",
            "client_type": "Negoziante",
        },
    }

    response = client.post(
        f"/contacts/{contact_id}/pipeline-membership",
        json=payload,
        headers={"X-Actor-Id": "usr_123"},
    )

    assert response.status_code == status.HTTP_201_CREATED
    body = response.json()
    assert body["conflict"] is False
    assert body["membership"]["pipeline"] == "PUSH"
    assert body["membership"]["stage"] == "QUALIFICATI"
    assert body["history"]["performed_by"] == "usr_123"

    histories = _get_histories_for(prisma_stub, contact_id)
    assert len(histories) == 1
    assert histories[0]["performedById"] == "usr_123"

    # pipeline state stored for the contact
    states = [state for state in prisma_stub.pipelinestate._data.values() if state["contactId"] == contact_id]
    assert len(states) == 1
    assert states[0]["stageKey"] == "QUALIFICATI"
    assert states[0]["pipelineType"] == PipelineType.PUSH


def test_create_membership_conflict_returns_existing_state(client, prisma_stub):
    contact_id = "ct_67890"
    _seed_contact(prisma_stub, contact_id)

    request = MembershipRequest(pipeline="PUSH", stage="QUALIFICATI")

    first = client.post(
        f"/contacts/{contact_id}/pipeline-membership",
        json=request.model_dump(),
        headers={"X-Actor-Id": "usr_123"},
    )
    assert first.status_code == status.HTTP_201_CREATED

    second = client.post(
        f"/contacts/{contact_id}/pipeline-membership",
        json=request.model_dump(),
        headers={"X-Actor-Id": "usr_123"},
    )
    assert second.status_code == status.HTTP_200_OK
    body = second.json()
    assert body["conflict"] is True
    assert body["existing"]["pipeline"] == "PUSH"
    assert body["existing"]["stage"] == "QUALIFICATI"
    assert body.get("history") is None


def test_create_membership_requires_actor_header(client, prisma_stub):
    contact_id = "ct_11111"
    _seed_contact(prisma_stub, contact_id)

    response = client.post(
        f"/contacts/{contact_id}/pipeline-membership",
        json={"pipeline": "PUSH", "stage": "QUALIFICATI"},
    )
    assert response.status_code == status.HTTP_422_UNPROCESSABLE_ENTITY
    assert response.json()["detail"] == "Header X-Actor-Id mancante."


def test_get_membership_returns_summary(client, prisma_stub):
    contact_id = "ct_22222"
    _seed_contact(prisma_stub, contact_id)

    client.post(
        f"/contacts/{contact_id}/pipeline-membership",
        json={"pipeline": "PUSH", "stage": "QUALIFICATI"},
        headers={"X-Actor-Id": "usr_123"},
    )

    response = client.get(
        f"/contacts/{contact_id}/pipeline-membership",
        headers={"X-Actor-Id": "usr_123"},
    )
    assert response.status_code == status.HTTP_200_OK
    body = response.json()
    assert body["exists"] is True
    assert body["pipeline"] == "PUSH"
    assert body["stage"] == "QUALIFICATI"
    assert body["extras"]["owner_id"] == "usr_123"
