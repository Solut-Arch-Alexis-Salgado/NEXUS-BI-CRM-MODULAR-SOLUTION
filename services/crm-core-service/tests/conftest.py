from pathlib import Path
from types import ModuleType
from enum import Enum
import sys

import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

SERVICE_ROOT = Path(__file__).resolve().parents[1]
if str(SERVICE_ROOT) not in sys.path:
    sys.path.append(str(SERVICE_ROOT))
TESTS_ROOT = SERVICE_ROOT / "tests"
if str(TESTS_ROOT) not in sys.path:
    sys.path.append(str(TESTS_ROOT))

try:
    import prisma  # type: ignore
    prisma.Prisma  # type: ignore[attr-defined]
except Exception:  # pragma: no cover - fallback for environments without prisma client
    prisma = ModuleType("prisma")

    class Prisma:  # type: ignore[override]
        def __init__(self, *args: object, **kwargs: object) -> None:
            raise RuntimeError("Prisma client is not available in the test environment")

    prisma.Prisma = Prisma  # type: ignore[attr-defined]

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
    sys.modules["prisma"] = prisma
    sys.modules["prisma.enums"] = enums_module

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
    prisma.models = models_module  # type: ignore[attr-defined]
    sys.modules["prisma.models"] = models_module

    errors_module = ModuleType("prisma.errors")

    class UniqueViolationError(Exception):
        pass

    class ForeignKeyViolationError(Exception):
        pass

    class RecordNotFoundError(Exception):
        pass

    errors_module.UniqueViolationError = UniqueViolationError
    errors_module.ForeignKeyViolationError = ForeignKeyViolationError
    errors_module.RecordNotFoundError = RecordNotFoundError
    prisma.errors = errors_module  # type: ignore[attr-defined]
    sys.modules["prisma.errors"] = errors_module

from app import dependencies
from app.routers import contact_membership as membership_router
from app.routers.contact_membership import router as contact_membership_router
from app.services.pipeline_service import PipelineService
from mocks.prisma_stubs import build_prisma_stub


@pytest.fixture(scope="session")
def test_app() -> FastAPI:
    application = FastAPI(title="CRM Core Service (Tests)")
    application.include_router(
        contact_membership_router, dependencies=[Depends(dependencies.get_current_user)]
    )
    return application


@pytest.fixture(scope="function")
def prisma_stub(monkeypatch, test_app: FastAPI):
    monkeypatch.setenv("PERMISSIONS_BYPASS", "true")
    stub = build_prisma_stub()
    test_app.state.prisma = stub

    async def _get_pipeline_service():
        return PipelineService(stub, permissions_bypass=True)

    test_app.dependency_overrides[membership_router.get_pipeline_service] = _get_pipeline_service
    yield stub
    test_app.dependency_overrides.pop(membership_router.get_pipeline_service, None)
    test_app.state.prisma = None


@pytest.fixture(scope="function")
def client(prisma_stub, monkeypatch, test_app: FastAPI):  # noqa: PT004 - fixture used for side effects
    monkeypatch.setenv("PERMISSIONS_BYPASS", "true")
    return TestClient(test_app)
