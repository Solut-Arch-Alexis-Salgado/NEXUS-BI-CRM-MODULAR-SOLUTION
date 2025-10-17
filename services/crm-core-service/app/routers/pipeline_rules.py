"""Router exposing canonical pipeline rules to clients."""

from __future__ import annotations

from fastapi import APIRouter

from ..rules import ADVANCE_REASONS, ALLOWED_TRANSITIONS, ARCHIVE_REASONS, CLIENT_TYPES

router = APIRouter(prefix="/pipeline", tags=["Pipeline Rules"])


@router.get("/rules")
def get_pipeline_rules() -> dict[str, object]:
    """Return the pipeline transition rules and metadata required by the FE."""

    return {
        "allowedTransitions": ALLOWED_TRANSITIONS,
        "advanceReasons": ADVANCE_REASONS,
        "archiveReasons": ARCHIVE_REASONS,
        "clientTypes": CLIENT_TYPES,
    }
