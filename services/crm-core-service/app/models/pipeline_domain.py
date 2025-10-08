"""Pydantic models for the transactional pipeline API."""

from __future__ import annotations

from datetime import datetime
from enum import Enum
from typing import Dict, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

PipelineTypeLiteral = Literal["PUSH", "PULL"]


class ArchiveReason(str, Enum):
    DUPLICATE = "DUPLICATE"
    NESSUNA_RISPOSTA = "NESSUNA_RISPOSTA"
    BUDGET_INSUFFICIENTE = "BUDGET_INSUFFICIENTE"
    NON_INTERESSATO = "NON_INTERESSATO"
    TEST = "TEST"
    ALTRO = "ALTRO"
    SUCCESSO_CLIENTE_ATTIVO = "SUCCESSO_CLIENTE_ATTIVO"


class IdempotencyMeta(BaseModel):
    key: Optional[str] = Field(default=None, description="Idempotency key provided by the client.")
    replayed: bool = Field(default=False, description="True if the response was replayed from cache.")


class PipelineStateOut(BaseModel):
    id: str
    contact_id: str
    pipeline_type: PipelineTypeLiteral
    stage_key: str
    created_at: datetime
    updated_at: datetime


class UnifiedPipelineStage(BaseModel):
    id: str
    name: str
    pipeline_type: PipelineTypeLiteral
    allowed_transitions: list[str] = Field(default_factory=list)


class PipelineHistoryOut(BaseModel):
    id: str
    contact_id: str
    from_pipeline: Optional[PipelineTypeLiteral] = None
    from_stage: Optional[str] = None
    to_pipeline: Optional[PipelineTypeLiteral] = None
    to_stage: Optional[str] = None
    performed_by: Optional[str] = None
    note: Optional[str] = None
    at: datetime


class AuditLogOut(BaseModel):
    id: str
    actor_id: Optional[str] = None
    event_type: str
    payload: Dict[str, object]
    created_at: datetime


class ContactStatusHistoryOut(BaseModel):
    id: str
    contact_id: str
    changed_by_user_id: Optional[str] = None
    from_status: Optional[str] = None
    to_status: Optional[str] = None
    pipeline_type: PipelineTypeLiteral
    stage: Optional[str] = None
    note: Optional[str] = None
    created_at: datetime


class ContactSummary(BaseModel):
    id: str
    first_name: str
    last_name: str
    email: str
    is_active: bool
    deleted_at: Optional[datetime] = None


class ArchiveRequestOut(BaseModel):
    id: str
    contact_id: str
    requested_by: str
    reason: str
    status: str
    decided_by: Optional[str] = None
    decided_at: Optional[datetime] = None
    created_at: datetime


class PromotionRequest(BaseModel):
    contact_id: str
    from_pipeline: PipelineTypeLiteral
    from_stage: str
    to_pipeline: PipelineTypeLiteral
    to_stage: str
    note: Optional[str] = None


class PromotionResponse(BaseModel):
    pipeline_state: PipelineStateOut
    history_entry: PipelineHistoryOut
    audit_log: AuditLogOut
    contact: ContactSummary
    tag_applied: bool
    idempotency: Optional[IdempotencyMeta] = None


class TransitionRequest(BaseModel):
    contact_id: str
    pipeline_type: PipelineTypeLiteral
    to_stage: str
    note: Optional[str] = None


class TransitionResponse(BaseModel):
    pipeline_state: PipelineStateOut
    history_entry: PipelineHistoryOut
    audit_log: AuditLogOut


class ArchiveRequestPayload(BaseModel):
    reason: ArchiveReason
    note: Optional[str] = None


class ArchiveActionResponse(BaseModel):
    pipeline_state: Optional[PipelineStateOut] = None
    history_entry: PipelineHistoryOut
    audit_log: AuditLogOut
    contact: Optional[ContactSummary] = None
    archive_request: Optional[ArchiveRequestOut] = None
    mode: str


class ArchiveDecisionPayload(BaseModel):
    request_id: Optional[str] = Field(default=None, description="Pending archive request identifier.")
    note: Optional[str] = None


class PermissionsResponse(BaseModel):
    user_id: str
    role: str
    canonical_role: str
    permissions: Dict[str, bool]


class ContactMembershipResponse(BaseModel):
    """Representation of the contact membership for a given pipeline."""

    model_config = ConfigDict(populate_by_name=True)

    exists: bool = Field(description="True when an active membership is present for the contact.")
    pipeline: Optional[PipelineTypeLiteral] = Field(
        default=None,
        description="Pipeline in which the contact currently has an active membership.",
    )
    stage: Optional[str] = Field(
        default=None,
        description="Stage assigned to the contact within the active pipeline membership.",
    )
    updated_at: Optional[datetime] = Field(
        default=None,
        alias="updatedAt",
        description="Timestamp of the most recent update to the membership state.",
    )

class ContactMembershipCreateResponse(ContactMembershipResponse):
    """Response returned after successfully creating a contact membership."""

    idempotency_key: str = Field(
        alias="idempotencyKey",
        description="Idempotency key associated with the creation response.",
    )


class CreateMembershipRequest(BaseModel):
    """Payload for creating a new pipeline membership for a contact."""

    pipeline: PipelineTypeLiteral = Field(description="Pipeline in which to add the contact.")
    stage: Optional[str] = Field(
        default=None,
        description="Stage to assign to the membership. Defaults to the pipeline canonical stage when omitted.",
    )
    note: Optional[str] = Field(
        default=None,
        description="Optional note to store alongside the membership creation event.",
    )
