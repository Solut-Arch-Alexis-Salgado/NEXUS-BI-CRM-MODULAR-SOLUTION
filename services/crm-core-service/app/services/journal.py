"""In-memory journal writer used to capture pipeline domain events."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone
from threading import Lock
from typing import Any, Dict, Iterable, List, Literal, Optional

JournalEventType = Literal[
    "stage_transition",
    "lead_recycle",
    "rework",
    "order_reopen",
    "archive_requested",
    "archive_approved",
    "archive_rejected",
]


@dataclass(slots=True)
class JournalEvent:
    """Representation of a journalled pipeline event."""

    type: JournalEventType
    contact_id: str
    from_pipeline: Optional[str]
    from_stage: Optional[str]
    to_pipeline: Optional[str]
    to_stage: Optional[str]
    performed_by: Optional[str]
    at: datetime
    payload: Dict[str, Any] = field(default_factory=dict)


_JOURNAL_EVENTS: List[JournalEvent] = []
_JOURNAL_LOCK = Lock()


def record_event(
    *,
    event_type: JournalEventType,
    contact_id: str,
    from_pipeline: Optional[str],
    from_stage: Optional[str],
    to_pipeline: Optional[str],
    to_stage: Optional[str],
    performed_by: Optional[str],
    payload: Optional[Dict[str, Any]] = None,
    occurred_at: Optional[datetime] = None,
) -> JournalEvent:
    """Append an event to the in-memory journal."""

    event = JournalEvent(
        type=event_type,
        contact_id=contact_id,
        from_pipeline=from_pipeline,
        from_stage=from_stage,
        to_pipeline=to_pipeline,
        to_stage=to_stage,
        performed_by=performed_by,
        at=occurred_at or datetime.now(timezone.utc),
        payload=payload or {},
    )

    with _JOURNAL_LOCK:
        _JOURNAL_EVENTS.append(event)

    return event


def list_events() -> Iterable[JournalEvent]:
    """Return a snapshot iterator of the journal events."""

    with _JOURNAL_LOCK:
        return list(_JOURNAL_EVENTS)


def clear_events() -> None:
    """Remove all events from the journal (useful for tests)."""

    with _JOURNAL_LOCK:
        _JOURNAL_EVENTS.clear()


def to_event_code(value):
    """
    Converte un Enum o una chiave legacy nel codice evento canonico (minuscolo).
    Gestisce:
    - Enum: usa .value
    - Stringhe MAIUSCOLE legacy: mappa alla forma canonica
    - Stringhe già canoniche: restituisce tali e quali
    """

    code = getattr(value, "value", value)
    mapping = {
        "CONTACT_ADDED_TO_PIPELINE": "contact_added_to_pipeline",
        "CONTACT_REOPENED": "order_reopen",
        "PIPELINE_STAGE_CHANGED": "stage_transition",
        "CONTACT_ARCHIVED": "archive_approved",
        "CONTACT_UNARCHIVED": "archive_rejected",
        "PROMOTION": "promotion",
        "TRANSITION": "transition",
        "ARCHIVE_REQUESTED": "archive_requested",
        "ARCHIVE_APPROVED": "archive_approved",
        "ARCHIVE_REJECTED": "archive_rejected",
    }
    return mapping.get(code, code)


# ---- Back-compat for legacy tests/imports ----
class AuditEventType:
    # Attributi legacy richiesti dai test (esposti come costanti in MAIUSCOLO)
    CONTACT_ADDED_TO_PIPELINE = "contact_added_to_pipeline"
    CONTACT_REOPENED = "order_reopen"
    PIPELINE_STAGE_CHANGED = "stage_transition"
    CONTACT_ARCHIVED = "archive_approved"
    CONTACT_UNARCHIVED = "archive_rejected"


