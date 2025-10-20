"""Pydantic models for the transactional pipeline API."""

from __future__ import annotations

from datetime import datetime
from enum import Enum
from typing import Any, Dict, Literal, Optional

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


class ArchiveOutcome(str, Enum):
    SUCCESS = "success"
    NEGATIVE = "negative"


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
    model_config = ConfigDict(json_schema_extra={
        "examples": [
            {
                "contact_id": "ct_12345",
                "from_pipeline": "PUSH",
                "from_stage": "QUALIFICATI",
                "to_pipeline": "PULL",
                "to_stage": "IN_LAVORAZIONE",
                "note": "Referente confermato, procedere con ordine.",
            }
        ]
    })

    contact_id: str
    from_pipeline: Literal["PUSH"]
    from_stage: Optional[str] = Field(
        default=None,
        description="Stage di origine nella pipeline PUSH. Se omesso viene rilevato automaticamente.",
    )
    to_pipeline: Literal["PULL"]
    to_stage: Optional[str] = Field(
        default=None,
        description="Stage di destinazione nella pipeline PULL. Predefinito allo stage canonico.",
    )
    note: Optional[str] = Field(
        default=None,
        description="Nota operativa associata alla promozione della pipeline.",
    )


class PromotionResponse(BaseModel):
    model_config = ConfigDict(json_schema_extra={
        "examples": [
            {
                "ok": True,
                "journal_id": "ph_67890",
                "from_pipeline": "PUSH",
                "to_pipeline": "PULL",
            }
        ]
    })

    ok: bool = Field(description="Esito della richiesta di promozione.")
    journal_id: str = Field(
        description="Identificativo dell'evento di journal (PipelineHistory) generato dalla promozione."
    )
    from_pipeline: Optional[PipelineTypeLiteral] = Field(
        default=None,
        description="Pipeline di origine della promozione.",
    )
    to_pipeline: Optional[PipelineTypeLiteral] = Field(
        default=None,
        description="Pipeline di destinazione della promozione.",
    )
    audit_log: Optional[AuditLogOut] = Field(
        default=None,
        description="AuditLog generato durante la promozione, se disponibile.",
    )


class TransitionRequest(BaseModel):
    model_config = ConfigDict(json_schema_extra={
        "examples": [
            {
                "contact_id": "ct_12345",
                "pipeline_type": "PUSH",
                "to_stage": "NEGOZIAZIONE",
                "reason": "Revisione preventivo",
                "notes": "Cliente richiede sconto del 5%.",
            }
        ]
    })

    contact_id: str
    pipeline_type: PipelineTypeLiteral
    to_stage: str
    reason: Optional[str] = Field(
        default=None,
        description="Motivazione della transizione, se prevista dalle regole di business.",
    )
    notes: Optional[str] = Field(
        default=None,
        description="Note operative facoltative per l'attività di transizione.",
    )


class TransitionResponse(BaseModel):
    pipeline_state: PipelineStateOut
    history_entry: PipelineHistoryOut
    audit_log: Optional[AuditLogOut] = Field(
        default=None,
        description="AuditLog associato alla transizione, se presente.",
    )
    journal_id: str


class ArchiveRequestPayload(BaseModel):
    model_config = ConfigDict(json_schema_extra={
        "examples": [
            {
                "outcome": "success",
                "reason": "Cliente attivato",
                "note": "Contratto firmato in data odierna.",
            }
        ]
    })

    outcome: ArchiveOutcome = Field(
        description="Esito della lavorazione associata all'archiviazione del contatto."
    )
    reason: Optional[str] = Field(
        default=None,
        description="Motivazione operativa dell'archiviazione. Viene accettata qualsiasi stringa."
    )
    note: Optional[str] = Field(
        default=None,
        description="Nota interna relativa alla richiesta di archiviazione.",
    )


class ArchiveActionResponse(BaseModel):
    model_config = ConfigDict(json_schema_extra={
        "examples": [
            {
                "pipeline_state": {
                    "id": "ps_123",
                    "contact_id": "ct_12345",
                    "pipeline_type": "PULL",
                    "stage_key": "ARCHIVED",
                    "created_at": "2024-05-05T15:20:00Z",
                    "updated_at": "2024-05-05T15:20:00Z",
                },
                "history_entry": {
                    "id": "ph_67890",
                    "contact_id": "ct_12345",
                    "from_pipeline": "PULL",
                    "from_stage": "IN_LAVORAZIONE",
                    "to_pipeline": "PULL",
                    "to_stage": "ARCHIVED",
                    "performed_by": "usr_987",
                    "note": "Contratto attivo",
                    "at": "2024-05-05T15:20:00Z",
                },
                "audit_log": {
                    "id": "al_321",
                    "actor_id": "usr_987",
                    "event_type": "ARCHIVE_APPROVED",
                    "payload": {
                        "contactId": "ct_12345",
                        "reason": "SUCCESSO_CLIENTE_ATTIVO",
                        "note": "Contratto firmato",
                        "mode": "IMMEDIATE",
                        "pipeline": "PULL",
                        "fromStage": "IN_LAVORAZIONE",
                    },
                    "created_at": "2024-05-05T15:20:00Z",
                },
                "contact": {
                    "id": "ct_12345",
                    "first_name": "Mario",
                    "last_name": "Rossi",
                    "email": "mario.rossi@example.com",
                    "is_active": False,
                    "deleted_at": "2024-05-05T15:20:00Z",
                },
                "archive_request": None,
                "mode": "IMMEDIATE",
                "archived_as": "success",
                "journal_id": "ph_67890",
            }
        ]
    })

    pipeline_state: Optional[PipelineStateOut] = None
    history_entry: PipelineHistoryOut
    audit_log: Optional[AuditLogOut] = Field(
        default=None,
        description="AuditLog generato durante l'archiviazione, se disponibile.",
    )
    contact: Optional[ContactSummary] = None
    archive_request: Optional[ArchiveRequestOut] = None
    mode: str
    archived_as: Optional[ArchiveOutcome] = Field(
        default=None,
        description="Classificazione dell'esito dell'archiviazione.",
    )
    journal_id: Optional[str] = Field(
        default=None,
        description="Identificativo dell'evento di PipelineHistory associato all'operazione.",
    )


class ArchiveDecisionPayload(BaseModel):
    request_id: Optional[str] = Field(default=None, description="Pending archive request identifier.")
    note: Optional[str] = None


class PermissionsResponse(BaseModel):
    user_id: str
    role: str
    canonical_role: str
    permissions: Dict[str, bool]


class ContactMembershipExtras(BaseModel):
    model_config = ConfigDict(json_schema_extra={
        "examples": [
            {
                "owner_id": "usr_123",
                "owner_name": "Giulia Bianchi",
                "client_type": "Tabaccheria",
                "last_transition_ts": "2024-05-01T08:30:00Z",
            }
        ]
    })

    owner_id: Optional[str] = Field(
        default=None,
        description="Identificativo dell'utente proprietario del contatto.",
    )
    owner_name: Optional[str] = Field(
        default=None,
        description="Nome completo o riferimento leggibile del proprietario.",
    )
    client_type: Optional[Literal["Tabaccheria", "Negoziante", "Distributore", "Corporate"]] = Field(
        default=None,
        description="Tipologia del cliente secondo il catalogo CRM.",
    )
    last_transition_ts: Optional[datetime] = Field(
        default=None,
        description="Timestamp dell'ultima transizione registrata per il contatto.",
    )


class ContactMembershipResponse(BaseModel):
    """Representation of the contact membership for a given pipeline."""

    model_config = ConfigDict(
        populate_by_name=True,
        json_schema_extra={
            "examples": [
                {
                    "exists": True,
                    "pipeline": "PULL",
                    "stage": "IN_LAVORAZIONE",
                    "updatedAt": "2024-04-28T10:15:00Z",
                    "extras": {
                        "owner_id": "usr_123",
                        "owner_name": "Giulia Bianchi",
                        "client_type": "Negoziante",
                        "last_transition_ts": "2024-04-27T09:00:00Z",
                    },
                }
            ]
        },
    )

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
    extras: Optional[ContactMembershipExtras] = Field(
        default=None,
        description="Metadati supplementari relativi al contatto e alla membership.",
    )


class MembershipSummary(BaseModel):
    """Compact representation of a membership returned by mutation endpoints."""

    model_config = ConfigDict(populate_by_name=True)

    pipeline: PipelineTypeLiteral
    stage: str
    updated_at: datetime = Field(alias="updatedAt")


class MembershipUpsertResponse(BaseModel):
    """Payload returned after attempting to upsert a membership."""

    model_config = ConfigDict(populate_by_name=True)

    conflict: bool
    membership: Optional[MembershipSummary] = None
    existing: Optional[MembershipSummary] = None
    history: Optional[PipelineHistoryOut] = None
    status_history: Optional[ContactStatusHistoryOut] = Field(
        default=None, alias="statusHistory"
    )
    audit: Optional[AuditLogOut] = None
    idempotency_key: Optional[str] = Field(
        default=None, alias="idempotencyKey"
    )
    journal_id: Optional[str] = None


class MembershipRequest(BaseModel):
    """Payload for creating or updating a pipeline membership for a contact."""

    pipeline: PipelineTypeLiteral = Field(description="Pipeline in which to add the contact.")
    stage: Optional[str] = Field(
        default=None,
        description="Stage to assign to the membership. Defaults to the pipeline canonical stage when omitted.",
    )
    extras: Optional[Dict[str, Any]] = Field(
        default=None,
        description="Metadati aggiuntivi eventualmente associati all'operazione.",
    )
