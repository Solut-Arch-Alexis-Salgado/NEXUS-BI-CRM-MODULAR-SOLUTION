import sys
from datetime import datetime, timezone
from enum import Enum
from pathlib import Path
from types import ModuleType, SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import asyncio
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from uuid import uuid4

SERVICE_ROOT = Path(__file__).resolve().parents[1]
if str(SERVICE_ROOT) not in sys.path:
    sys.path.append(str(SERVICE_ROOT))

try:
    import prisma  # type: ignore
except ImportError:  # pragma: no cover - fallback for environments without prisma client
    prisma = ModuleType("prisma")
    sys.modules["prisma"] = prisma

try:
    prisma.Prisma  # type: ignore[attr-defined]
except (AttributeError, RuntimeError):
    class Prisma:  # type: ignore[override]
        def __init__(self, *args: object, **kwargs: object) -> None:  # pragma: no cover - stub implementation
            raise RuntimeError("Prisma client is not available in the test environment")

    prisma.Prisma = Prisma  # type: ignore[attr-defined]

if not hasattr(prisma, "enums"):
    enums_module = ModuleType("prisma.enums")

    class PipelineType(str, Enum):
        PUSH = "PUSH"
        PULL = "PULL"

    class AuditEventType(str, Enum):
        PROMOTION = "PROMOTION"
        TRANSITION = "TRANSITION"
        ARCHIVE_REQUESTED = "ARCHIVE_REQUESTED"
        ARCHIVE_APPROVED = "ARCHIVE_APPROVED"
        ARCHIVE_REJECTED = "ARCHIVE_REJECTED"
        DATA_FIX = "DATA_FIX"
        CONTACT_ADDED_TO_PIPELINE = "CONTACT_ADDED_TO_PIPELINE"

    class ArchiveRequestStatus(str, Enum):
        PENDING = "PENDING"
        APPROVED = "APPROVED"
        REJECTED = "REJECTED"

    enums_module.PipelineType = PipelineType
    enums_module.AuditEventType = AuditEventType
    enums_module.ArchiveRequestStatus = ArchiveRequestStatus
    prisma.enums = enums_module  # type: ignore[attr-defined]
    sys.modules["prisma.enums"] = enums_module
else:
    sys.modules.setdefault("prisma.enums", prisma.enums)  # type: ignore[attr-defined]

try:  # pragma: no cover - ensure models module exists for imports
    import prisma.models  # type: ignore
except ImportError:
    models_module = ModuleType("prisma.models")
    for name in (
        "ArchiveRequest",
        "AuditLog",
        "Contact",
        "ContactStatusHistory",
        "PipelineHistory",
        "PipelineState",
    ):
        setattr(models_module, name, type(name, (), {}))
    sys.modules["prisma.models"] = models_module
    prisma.models = models_module  # type: ignore[attr-defined]

try:  # pragma: no cover - ensure errors module exists for imports
    import prisma.errors  # type: ignore
except ImportError:
    errors_module = ModuleType("prisma.errors")

    class UniqueViolationError(Exception):
        pass

    errors_module.UniqueViolationError = UniqueViolationError
    sys.modules["prisma.errors"] = errors_module
    prisma.errors = errors_module  # type: ignore[attr-defined]

from prisma.enums import ArchiveRequestStatus, PipelineType

from app.models.pipeline_domain import ArchiveOutcome, ArchiveReason
from app.routers.contacts_archive import (
    get_actor_context,
    get_pipeline_service,
    router as contacts_archive_router,
)
from app.services.permissions import ActorContext, PermissionMatrix
from app.services.pipeline_service import PipelineService


class _DummyService:
    async def archive_contact(self, **_: object) -> None:
        raise AssertionError("archive_contact should not be called for invalid payloads")


def _build_actor() -> ActorContext:
    permissions = PermissionMatrix(
        promote=True,
        transition=True,
        archive_immediate=True,
        archive_request=True,
        approve_archive=True,
        reject_archive=True,
    )
    return ActorContext(id="actor-1", role="CEO", original_role="CEO", permissions=permissions)


# ANCHOR: TESTS_ASSERT_JOURNAL_BEGIN
def assert_journal_id(payload: object) -> None:
    if isinstance(payload, dict):
        journal_id = payload.get("journal_id")
    else:
        journal_id = getattr(payload, "journal_id", None)
    assert isinstance(journal_id, str) and bool(journal_id.strip())


# ANCHOR: TESTS_ASSERT_JOURNAL_END


def test_archive_endpoint_requires_reason() -> None:
    app = FastAPI()
    app.include_router(contacts_archive_router)

    async def override_service() -> _DummyService:
        return _DummyService()

    app.dependency_overrides[get_pipeline_service] = override_service
    app.dependency_overrides[get_actor_context] = _build_actor

    client = TestClient(app)
    response = client.post(
        "/contacts/contact-123/archive",
        json={"note": "Missing reason"},
        headers=archive_headers(),
    )
    assert response.status_code == 422


def test_archive_immediately_audit_tracks_reason_and_note() -> None:
    service = PipelineService(MagicMock())
    prisma = SimpleNamespace()

    now = datetime.now(timezone.utc)
    state = SimpleNamespace(
        id="state-1",
        stageKey="ATTIVO",
        pipelineType=PipelineType.PULL,
        updatedAt=now,
    )
    contact = SimpleNamespace(
        id="contact-1",
        firstName="Mario",
        lastName="Rossi",
        email="mario@example.com",
        isActive=True,
        deletedAt=None,
    )
    actor = _build_actor()
    note = "Archiviazione immediata"
    reason = ArchiveReason.DUPLICATE

    prisma.pipelinestate = SimpleNamespace(
        update_many=AsyncMock(return_value=SimpleNamespace(count=1)),
        find_unique=AsyncMock(
            return_value=SimpleNamespace(
                id=state.id,
                contactId=contact.id,
                pipelineType=state.pipelineType,
                stageKey="ARCHIVED",
                createdAt=now,
                updatedAt=now,
            )
        ),
    )

    async def history_side_effect(*, data: dict) -> SimpleNamespace:
        performed_by = data["performedBy"]["connect"]["id"]
        return SimpleNamespace(
            id="history-1",
            contactId=data["contactId"],
            fromPipeline=data["fromPipeline"],
            fromStage=data["fromStage"],
            toPipeline=data["toPipeline"],
            toStage=data["toStage"],
            performedById=performed_by,
            note=data["note"],
            occurredAt=now,
        )

    prisma.pipelinehistory = SimpleNamespace(create=AsyncMock(side_effect=history_side_effect))

    prisma.contact = SimpleNamespace(
        update=AsyncMock(
            return_value=SimpleNamespace(
                id=contact.id,
                firstName=contact.firstName,
                lastName=contact.lastName,
                email=contact.email,
                isActive=False,
                deletedAt=now,
            )
        )
    )

    async def audit_side_effect(*, data: dict) -> SimpleNamespace:
        return SimpleNamespace(
            id="audit-1",
            actorId=data["actorId"],
            eventType=data["eventType"],
            payload=data["payload"],
            createdAt=now,
        )

    prisma.auditlog = SimpleNamespace(create=AsyncMock(side_effect=audit_side_effect))

    result = asyncio.run(
        service._archive_immediately(
            prisma=prisma,
            state=state,
            contact=contact,
            actor=actor,
            actor_id=actor.id,
            reason=reason,
            note=note,
            archived_as=ArchiveOutcome.NEGATIVE,
        )
    )

    assert_journal_id(result)

    history_call = prisma.pipelinehistory.create.await_args
    assert history_call.kwargs["data"]["note"] == note
    assert history_call.kwargs["data"]["performedBy"] == {"connect": {"id": actor.id}}

    audit_call = prisma.auditlog.create.await_args
    payload = audit_call.kwargs["data"]["payload"]
    assert payload["reason"] == reason.value
    assert payload["note"] == note

    assert result["history_entry"]["note"] == note
    assert result["audit_log"]["payload"]["reason"] == reason.value
    assert result["audit_log"]["payload"]["note"] == note


def test_request_archive_persists_reason_and_note() -> None:
    service = PipelineService(MagicMock())
    prisma = SimpleNamespace()

    now = datetime.now(timezone.utc)
    state = SimpleNamespace(
        id="state-1",
        contactId="contact-1",
        stageKey="ATTIVO",
        pipelineType=PipelineType.PUSH,
        createdAt=now,
        updatedAt=now,
    )
    contact = SimpleNamespace(
        id="contact-1",
        firstName="Mario",
        lastName="Rossi",
        email="mario@example.com",
        isActive=True,
        deletedAt=None,
    )
    actor = _build_actor()
    note = "In attesa di conferma"
    reason = ArchiveReason.NON_INTERESSATO

    prisma.archiverequest = SimpleNamespace(
        create=AsyncMock(
            return_value=SimpleNamespace(
                id="request-1",
                contactId=contact.id,
                requestedById=actor.id,
                reason=reason.value,
                status=ArchiveRequestStatus.PENDING,
                decidedById=None,
                decidedAt=None,
                createdAt=now,
            )
        )
    )

    async def history_side_effect(*, data: dict) -> SimpleNamespace:
        performed_by = data["performedBy"]["connect"]["id"]
        return SimpleNamespace(
            id="history-2",
            contactId=data["contactId"],
            fromPipeline=data["fromPipeline"],
            fromStage=data["fromStage"],
            toPipeline=data["toPipeline"],
            toStage=data["toStage"],
            performedById=performed_by,
            note=data["note"],
            occurredAt=now,
        )

    prisma.pipelinehistory = SimpleNamespace(create=AsyncMock(side_effect=history_side_effect))

    async def audit_side_effect(*, data: dict) -> SimpleNamespace:
        return SimpleNamespace(
            id="audit-2",
            actorId=data["actorId"],
            eventType=data["eventType"],
            payload=data["payload"],
            createdAt=now,
        )

    prisma.auditlog = SimpleNamespace(create=AsyncMock(side_effect=audit_side_effect))

    prisma.contact = SimpleNamespace(
        update=AsyncMock(return_value=contact)
    )

    payload = asyncio.run(
        service._request_archive(
            prisma=prisma,
            state=state,
            contact=contact,
            actor=actor,
            actor_id=actor.id,
            reason=reason,
            note=note,
            archived_as=ArchiveOutcome.NEGATIVE,
        )
    )

    assert_journal_id(payload)

    request_call = prisma.archiverequest.create.await_args
    assert request_call.kwargs["data"]["reason"] == reason.value

    history_call = prisma.pipelinehistory.create.await_args
    assert history_call.kwargs["data"]["performedBy"] == {"connect": {"id": actor.id}}

    audit_call = prisma.auditlog.create.await_args
    audit_payload = audit_call.kwargs["data"]["payload"]
    assert audit_payload["reason"] == reason.value
    assert audit_payload["note"] == note

    assert payload["history_entry"]["note"] == note
    assert payload["audit_log"]["payload"]["reason"] == reason.value
    assert payload["audit_log"]["payload"]["note"] == note
# ANCHOR: TESTS_HEADERS_BEGIN
def archive_headers(extra_headers: dict[str, str] | None = None) -> dict[str, str]:
    headers = {
        "X-Actor-Id": "actor-1",
        "Idempotency-Key": str(uuid4()),
    }
    if extra_headers:
        headers.update(extra_headers)
    return headers


# ANCHOR: TESTS_HEADERS_END
