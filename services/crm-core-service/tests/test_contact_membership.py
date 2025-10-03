import sys
import asyncio
from types import SimpleNamespace
from uuid import UUID

import pytest
from fastapi import HTTPException

from . import test_archive_workflows as archive_stubs

SERVICE_ROOT = archive_stubs.SERVICE_ROOT
if str(SERVICE_ROOT) not in sys.path:
    sys.path.append(str(SERVICE_ROOT))

from prisma.errors import UniqueViolationError

from app.routers import contact_membership as contact_membership_router
from app.services.pipeline_service import PipelineService, PipelineServiceError
from app.services.permissions import ActorContext, PermissionMatrix
from app.models.pipeline_domain import (
    ContactMembershipCreateResponse,
    ContactMembershipResponse,
    CreateMembershipRequest,
)

PipelineType = archive_stubs.PipelineType
AuditEventType = archive_stubs.AuditEventType


class _AsyncTx:
    def __init__(self, prisma):
        self._prisma = prisma

    async def __aenter__(self):
        return self._prisma

    async def __aexit__(self, exc_type, exc, tb):
        return False


def _actor_with_permissions(*, promote: bool = False, transition: bool = False) -> ActorContext:
    permissions = PermissionMatrix(
        promote=promote,
        transition=transition,
        archive_immediate=False,
        archive_request=False,
        approve_archive=False,
        reject_archive=False,
    )
    return ActorContext(id="actor-1", role="AGENTE", original_role="AGENTE", permissions=permissions)


def test_get_contact_membership_returns_false_when_missing():
    service = PipelineService(SimpleNamespace())
    service._client.pipelinestate = SimpleNamespace(find_many=archive_stubs.AsyncMock(return_value=[]))

    result = asyncio.run(service.get_contact_membership("contact-1"))

    parsed = ContactMembershipResponse(**result)
    assert parsed.exists is False
    assert parsed.pipeline is None
    assert parsed.stage is None
    assert parsed.updated_at is None


def test_get_contact_membership_raises_on_multiple_states():
    service = PipelineService(SimpleNamespace())
    now = archive_stubs.datetime.now(archive_stubs.timezone.utc)
    state_one = SimpleNamespace(
        id="state-1",
        contactId="contact-1",
        pipelineType=PipelineType.PUSH,
        stageKey="NUOVI",
        createdAt=now,
        updatedAt=now,
    )
    state_two = SimpleNamespace(
        id="state-2",
        contactId="contact-1",
        pipelineType=PipelineType.PULL,
        stageKey="NUOVO_ORDINE",
        createdAt=now,
        updatedAt=now,
    )
    service._client.pipelinestate = SimpleNamespace(
        find_many=archive_stubs.AsyncMock(return_value=[state_one, state_two])
    )

    with pytest.raises(PipelineServiceError) as excinfo:
        asyncio.run(service.get_contact_membership("contact-1"))

    assert excinfo.value.status_code == 409


def test_create_membership_reopens_archived_contact_and_logs_events():
    client = SimpleNamespace()
    service = PipelineService(client, permissions_bypass=False)
    actor = _actor_with_permissions(promote=True)

    now = archive_stubs.datetime.now(archive_stubs.timezone.utc)
    contact = SimpleNamespace(id="contact-1", deletedAt=now, isActive=False)

    prisma = SimpleNamespace()
    prisma.pipelinestate = SimpleNamespace(
        find_many=archive_stubs.AsyncMock(return_value=[]),
        create=archive_stubs.AsyncMock(
            return_value=SimpleNamespace(
                id="state-1",
                contactId=contact.id,
                pipelineType=PipelineType.PUSH,
                stageKey="NUOVI",
                createdAt=now,
                updatedAt=now,
            )
        ),
    )
    prisma.contact = SimpleNamespace(
        find_unique=archive_stubs.AsyncMock(return_value=contact),
        update=archive_stubs.AsyncMock(return_value=contact),
    )
    prisma.pipelinehistory = SimpleNamespace(
        create=archive_stubs.AsyncMock(
            return_value=SimpleNamespace(
                id="history-1",
                contactId=contact.id,
                fromPipeline=None,
                fromStage=None,
                toPipeline=PipelineType.PUSH,
                toStage="NUOVI",
                performedById=actor.id,
                note="Benvenuto",
                occurredAt=now,
            )
        )
    )
    prisma.contactstatushistory = SimpleNamespace(
        create=archive_stubs.AsyncMock(
            return_value=SimpleNamespace(
                id="status-1",
                contactId=contact.id,
                changedByUserId=actor.id,
                fromStatus=None,
                toStatus=f"{PipelineType.PUSH.value}:NUOVI",
                pipelineType=PipelineType.PUSH,
                stage="NUOVI",
                note="Benvenuto",
                createdAt=now,
            )
        )
    )
    prisma.auditlog = SimpleNamespace(
        create=archive_stubs.AsyncMock(
            return_value=SimpleNamespace(
                id="audit-1",
                actorId=actor.id,
                eventType=AuditEventType.CONTACT_ADDED_TO_PIPELINE,
                payload={},
                createdAt=now,
            )
        )
    )

    client.tx = archive_stubs.MagicMock(return_value=_AsyncTx(prisma))

    result = asyncio.run(
        service.create_contact_membership(
            contact_id=contact.id,
            pipeline=PipelineType.PUSH,
            stage=None,
            actor=actor,
            note="Benvenuto",
        )
    )

    payload = ContactMembershipCreateResponse(**result)
    assert payload.exists is True
    assert payload.pipeline == PipelineType.PUSH.value
    assert payload.stage == "NUOVI"
    assert payload.updated_at is not None
    assert payload.idempotency_key is not None
    # Ensure key is valid UUID string
    UUID(payload.idempotency_key)

    update_call = prisma.contact.update.await_args.kwargs
    assert update_call["data"]["deletedAt"] is None
    assert update_call["data"]["isActive"] is True

    audit_args = prisma.auditlog.create.await_args.kwargs
    assert audit_args["data"]["eventType"] == AuditEventType.CONTACT_ADDED_TO_PIPELINE
    assert audit_args["data"]["payload"]["stage"] == "NUOVI"

    status_args = prisma.contactstatushistory.create.await_args.kwargs
    assert status_args["data"]["pipelineType"] == PipelineType.PUSH
    assert status_args["data"]["stage"] == "NUOVI"


def test_create_membership_requires_permission_when_not_bypassed():
    service = PipelineService(SimpleNamespace(), permissions_bypass=False)
    actor = _actor_with_permissions()

    with pytest.raises(PipelineServiceError) as excinfo:
        asyncio.run(
            service.create_contact_membership(
                contact_id="contact-1",
                pipeline=PipelineType.PUSH,
                stage=None,
                actor=actor,
                note=None,
            )
        )

    assert excinfo.value.status_code == 403


def test_create_membership_conflict_returns_structured_detail_from_precheck():
    client = SimpleNamespace()
    service = PipelineService(client, permissions_bypass=False)
    actor = _actor_with_permissions(promote=True)

    prisma = SimpleNamespace(
        pipelinestate=SimpleNamespace(
            find_many=archive_stubs.AsyncMock(
                return_value=[SimpleNamespace(id="state-1", pipelineType=PipelineType.PUSH)]
            )
        )
    )

    client.tx = archive_stubs.MagicMock(return_value=_AsyncTx(prisma))

    with pytest.raises(PipelineServiceError) as excinfo:
        asyncio.run(
            service.create_contact_membership(
                contact_id="contact-1",
                pipeline=PipelineType.PUSH,
                stage=None,
                actor=actor,
                note=None,
            )
        )

    assert excinfo.value.status_code == 409
    assert excinfo.value.detail == {"code": "ALREADY_IN_PIPELINE"}


def test_create_membership_conflict_when_contact_in_different_pipeline():
    client = SimpleNamespace()
    service = PipelineService(client, permissions_bypass=False)
    actor = _actor_with_permissions(promote=True)

    prisma = SimpleNamespace(
        pipelinestate=SimpleNamespace(
            find_many=archive_stubs.AsyncMock(
                return_value=[
                    SimpleNamespace(
                        id="state-2",
                        pipelineType=PipelineType.PULL,
                        stageKey="NUOVO_ORDINE",
                    )
                ]
            )
        )
    )

    client.tx = archive_stubs.MagicMock(return_value=_AsyncTx(prisma))

    with pytest.raises(PipelineServiceError) as excinfo:
        asyncio.run(
            service.create_contact_membership(
                contact_id="contact-1",
                pipeline=PipelineType.PUSH,
                stage=None,
                actor=actor,
                note=None,
            )
        )

    assert excinfo.value.status_code == 409
    assert excinfo.value.detail == {"code": "ALREADY_IN_PIPELINE"}


def test_create_membership_conflict_returns_structured_detail_from_unique_violation():
    client = SimpleNamespace()
    service = PipelineService(client, permissions_bypass=False)
    actor = _actor_with_permissions(promote=True)

    contact = SimpleNamespace(id="contact-1", deletedAt=None, isActive=True)

    prisma = SimpleNamespace(
        pipelinestate=SimpleNamespace(
            find_many=archive_stubs.AsyncMock(return_value=[]),
            create=archive_stubs.AsyncMock(side_effect=UniqueViolationError(data={})),
        ),
        contact=SimpleNamespace(
            find_unique=archive_stubs.AsyncMock(return_value=contact),
            update=archive_stubs.AsyncMock(return_value=contact),
        ),
    )

    client.tx = archive_stubs.MagicMock(return_value=_AsyncTx(prisma))

    with pytest.raises(PipelineServiceError) as excinfo:
        asyncio.run(
            service.create_contact_membership(
                contact_id=contact.id,
                pipeline=PipelineType.PUSH,
                stage=None,
                actor=actor,
                note=None,
            )
        )

    assert excinfo.value.status_code == 409
    assert excinfo.value.detail == {"code": "ALREADY_IN_PIPELINE"}


def test_contact_membership_endpoint_propagates_structured_detail():
    actor = _actor_with_permissions(promote=True)
    request = CreateMembershipRequest(pipeline="PUSH", stage=None, note=None)
    error = PipelineServiceError(409, {"code": "ALREADY_IN_PIPELINE"})
    service = SimpleNamespace(
        create_contact_membership=archive_stubs.AsyncMock(side_effect=error)
    )

    with pytest.raises(HTTPException) as excinfo:
        asyncio.run(
            contact_membership_router.create_membership(
                contact_id="contact-1",
                request=request,
                service=service,
                actor=actor,
            )
        )

    assert excinfo.value.status_code == 409
    assert excinfo.value.detail == {"code": "ALREADY_IN_PIPELINE"}
