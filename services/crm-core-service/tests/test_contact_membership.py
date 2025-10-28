from __future__ import annotations

from datetime import datetime, timezone
from uuid import uuid4

import pytest
from fastapi import status

from prisma.enums import PipelineType

from app.models.pipeline_domain import MembershipRequest


# ANCHOR: TESTS_HEADERS_BEGIN
def mutation_headers(extra_headers: dict[str, str] | None = None) -> dict[str, str]:
    headers = {
        "X-Actor-Id": "usr_123",
        "Idempotency-Key": str(uuid4()),
    }
    if extra_headers:
        headers.update(extra_headers)
    return headers


# ANCHOR: TESTS_HEADERS_END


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
        headers=mutation_headers(),
    )

    assert response.status_code == status.HTTP_201_CREATED
    body = response.json()
    assert body["conflict"] is False
    assert body["membership"]["pipeline"] == "PUSH"
    assert body["membership"]["stage"] == "QUALIFICATI"
    assert body["history"]["performed_by"] == "usr_123"
    # ANCHOR: TESTS_ASSERT_JOURNAL_BEGIN
    journal_id = body.get("journal_id")
    assert isinstance(journal_id, str) and journal_id.strip()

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
        headers=mutation_headers(),
    )
    assert first.status_code == status.HTTP_201_CREATED
    first_body = first.json()
    first_journal_id = first_body.get("journal_id")
    assert isinstance(first_journal_id, str) and first_journal_id.strip()

    second = client.post(
        f"/contacts/{contact_id}/pipeline-membership",
        json=request.model_dump(),
        headers=mutation_headers(),
    )
    assert second.status_code == status.HTTP_200_OK
    body = second.json()
    assert body["conflict"] is True
    assert body["existing"]["pipeline"] == "PUSH"
    assert body["existing"]["stage"] == "QUALIFICATI"
    assert body.get("history") is None
    journal_id = body.get("journal_id")
    assert isinstance(journal_id, str) and journal_id.strip()
    # ANCHOR: TESTS_ASSERT_JOURNAL_END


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
        headers=mutation_headers(),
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
