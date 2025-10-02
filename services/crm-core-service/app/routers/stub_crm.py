from __future__ import annotations

import json
import os
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Iterable, Literal, Optional
from uuid import uuid4

from fastapi import APIRouter, Header, HTTPException, Query, Response, status
from pydantic import BaseModel, EmailStr, Field

from ..models import (
    ArchiveRequest,
    ArchiveResponse,
    ContactStatusHistoryEntry,
    MembershipInfo,
    MembershipResponse,
    PermissionFlags,
    PipelineTypeLiteral,
    PromoteRequest,
    PromoteResponse,
)

DATA_DIR = Path(__file__).resolve().parent.parent / "stubs"

LeadStage = Literal["NUOVI", "QUALIFICATI", "PROPOSTA", "NEGOZIAZIONE", "CONFERMA", "ATTIVO", "PERSO"]
PullPipelineStatus = Literal["NUOVO_ORDINE", "IN_LAVORAZIONE", "EVASO", "NON_EVASO"]
PipelineType = Literal["PUSH", "PULL"]
OrderStatus = Literal["DRAFT", "CONFIRM", "SUBMITTED"]
InteractionChannel = Literal["CALL", "MESSAGE", "VISIT", "EMAIL"]
Territory = Literal["FRANCESCO", "JOHN", "IVAN_CEO"]


def _load_fixture(name: str) -> list[dict]:
    path = DATA_DIR / f"{name}.json"
    if not path.exists():
        raise RuntimeError(f"Fixture {path} is missing")
    with path.open("r", encoding="utf-8") as file:
        return json.load(file)


class RfmScore(BaseModel):
    recencyDays: int
    frequency: int
    monetary: float
    segment: str


class RfmScoreUpdate(BaseModel):
    recencyDays: Optional[int] = None
    frequency: Optional[int] = None
    monetary: Optional[float] = None
    segment: Optional[str] = None


class ClusterTags(BaseModel):
    clienti: str
    prodotti: str


class ClusterTagsUpdate(BaseModel):
    clienti: Optional[str] = None
    prodotti: Optional[str] = None


class ContactBase(BaseModel):
    firstName: str
    lastName: str
    email: EmailStr
    phone: Optional[str] = None
    company: Optional[str] = None
    region: Optional[str] = None
    province: Optional[str] = None
    tags: list[str] = Field(default_factory=list)
    rfm: Optional[RfmScore] = None
    clusters: Optional[ClusterTags] = None


class Contact(ContactBase):
    id: str
    ownerId: str
    territory: Territory
    lifetimeValue: Optional[float] = None
    lastOrderDate: Optional[str] = None
    updatedAt: Optional[str] = None
    isActive: bool = False


class ContactCreate(ContactBase):
    ownerId: str
    territory: Territory
    isActive: Optional[bool] = None


class ContactUpdate(BaseModel):
    firstName: Optional[str] = None
    lastName: Optional[str] = None
    email: Optional[EmailStr] = None
    phone: Optional[str] = None
    company: Optional[str] = None
    region: Optional[str] = None
    province: Optional[str] = None
    tags: Optional[list[str]] = None
    rfm: Optional[RfmScoreUpdate | None] = None
    clusters: Optional[ClusterTagsUpdate | None] = None
    lifetimeValue: Optional[float] = None
    lastOrderDate: Optional[str] = None
    isActive: Optional[bool] = None


class ContactListResponse(BaseModel):
    items: list[Contact]
    page: int
    pageSize: int
    total: int


class LeadValue(BaseModel):
    amount: float
    currency: str


class LeadTimelineEvent(BaseModel):
    id: str
    at: str
    channel: InteractionChannel
    summary: str
    meta: Optional[dict] = None


class LeadReminder(BaseModel):
    nextAt: Optional[str] = None
    snoozedUntil: Optional[str] = None


class Lead(BaseModel):
    id: str
    contactId: str
    ownerId: str
    territory: Territory
    title: str
    stage: LeadStage
    status: LeadStage
    value: LeadValue
    probability: float
    notes: Optional[str] = None
    createdAt: str
    updatedAt: str
    timeline: list[LeadTimelineEvent] = Field(default_factory=list)
    reminder: Optional[LeadReminder] = None


class LeadCreate(BaseModel):
    contactId: str
    ownerId: str
    territory: Territory
    title: str
    amount: float
    currency: str = "EUR"
    notes: Optional[str] = None


class LeadUpdate(BaseModel):
    title: Optional[str] = None
    notes: Optional[str] = None
    probability: Optional[float] = None
    reminder: Optional[LeadReminder] = None
    stage: Optional[LeadStage] = None
    status: Optional[LeadStage] = None
    value: Optional[LeadValue] = None
    timeline: Optional[list[LeadTimelineEvent]] = None


class LeadStageUpdate(BaseModel):
    stage: LeadStage


class PullPipelineItem(BaseModel):
    id: str
    contactId: str
    contactName: Optional[str] = None
    ownerId: str
    ownerName: Optional[str] = None
    territory: Optional[Territory] = None
    status: PullPipelineStatus
    expectedValue: Optional[float] = None
    lastOrderDate: Optional[str] = None
    notes: Optional[str] = None
    createdAt: str
    updatedAt: str


class PullPipelineStageUpdate(BaseModel):
    itemId: Optional[str] = None
    status: PullPipelineStatus


class PipelineEntryCreate(BaseModel):
    pipeline: PipelineType
    contactId: str
    ownerId: str
    territory: Territory
    amount: Optional[float] = None
    expectedValue: Optional[float] = None
    title: Optional[str] = None


class JournalEntry(BaseModel):
    id: str
    contactId: str
    pipeline: Optional[PipelineType] = None
    kind: Literal["STAGE_CHANGE", "NOTE", "ORDER"]
    performedAt: str
    actor: str
    fromStage: Optional[str] = None
    toStage: Optional[str] = None
    note: Optional[str] = None


class JournalCreatePayload(BaseModel):
    contactId: str
    pipeline: Optional[PipelineType] = None
    kind: Literal["STAGE_CHANGE", "NOTE", "ORDER"]
    performedAt: Optional[str] = None
    actor: str
    fromStage: Optional[str] = None
    toStage: Optional[str] = None
    note: Optional[str] = None


class OrderItem(BaseModel):
    sku: str
    name: str
    qty: float
    unitPrice: float


class OrderTotals(BaseModel):
    subtotal: float
    vatPct: float
    vat: float
    grandTotal: float


class Order(BaseModel):
    id: str
    contactId: str
    ownerId: str
    territory: Territory
    status: OrderStatus
    items: list[OrderItem]
    totals: OrderTotals
    history: list[dict]
    createdAt: str
    updatedAt: str


class OrderLineInput(BaseModel):
    sku: str
    name: str | None = None
    qty: float
    unitPrice: float


class OrderCreate(BaseModel):
    contactId: str
    ownerId: str
    territory: Territory
    status: OrderStatus
    orderDate: str | None = None
    lines: list[OrderLineInput]


class AccountSnapshot(BaseModel):
    accountId: str
    contactId: str
    company: str
    territory: Territory
    lastOrderAt: Optional[str] = None
    revenue90d: Optional[float] = None
    orders90d: Optional[int] = None
    rfm: Optional[RfmScore] = None


router = APIRouter(prefix="/crm", tags=["Stub CRM"])

_contacts: list[Contact] = [Contact(**item) for item in _load_fixture("crm_contacts")]
_archived_contacts: list[dict] = []
_leads: list[Lead] = [Lead(**({**item, "status": item.get("status") or item.get("stage")})) for item in _load_fixture("crm_leads")]
_orders: list[Order] = [Order(**item) for item in _load_fixture("crm_orders")]
_pull_pipeline: list[PullPipelineItem] = [
    PullPipelineItem(**item) for item in _load_fixture("crm_pipeline_pull")
]
_accounts: list[AccountSnapshot] = [
    AccountSnapshot(**item) for item in _load_fixture("crm_account_snapshots")
]
_journal_entries: list[JournalEntry] = [
    JournalEntry(**item) for item in _load_fixture("crm_journal")
]

_status_history: list[ContactStatusHistoryEntry] = [
    ContactStatusHistoryEntry(**item)
    for item in _load_fixture("crm_status_history")
]

_pipeline_memberships: list[_MembershipState] = []

_PUSH_STAGE_ORDER: list[LeadStage] = [
    "NUOVI",
    "QUALIFICATI",
    "PROPOSTA",
    "NEGOZIAZIONE",
    "CONFERMA",
    "ATTIVO",
    "PERSO",
]

_PUSH_STAGE_PROBABILITY: dict[LeadStage, float] = {
    "NUOVI": 0.05,
    "QUALIFICATI": 0.2,
    "PROPOSTA": 0.45,
    "NEGOZIAZIONE": 0.65,
    "CONFERMA": 0.85,
    "ATTIVO": 1.0,
    "PERSO": 0.0,
}


@dataclass
class _MembershipState:
    id: str
    contactId: str
    pipeline: PipelineTypeLiteral
    stage: str
    isActive: bool
    activatedAt: str
    deactivatedAt: Optional[str] = None


_ALLOWED_ARCHIVE_ROLES: set[str] = {"BACKOFFICE", "CEO", "OWNER"}
_ALLOWED_ARCHIVE_STAGES: dict[PipelineTypeLiteral, set[str]] = {
    "PUSH": {"ATTIVO", "PERSO"},
    "PULL": {"EVASO", "NON_EVASO"},
}

_PUSH_STAGE_ALIASES: dict[str, str] = {
    "NUOVI": "NUOVI",
    "QUALIFICATI": "QUALIFICATI",
    "PROPOSTA": "PROPOSTA",
    "NEGOZIAZIONE": "NEGOZIAZIONE",
    "CONFERMA": "CONFERMA",
    "CONFIRM": "CONFERMA",
    "ATTIVO": "ATTIVO",
    "ACTIVE": "ATTIVO",
    "PERSO": "PERSO",
    "LOST": "PERSO",
}

_PULL_STAGE_ALIASES: dict[str, str] = {
    "NUOVO_ORDINE": "NUOVO_ORDINE",
    "NEW_ORDER": "NUOVO_ORDINE",
    "IN_LAVORAZIONE": "IN_LAVORAZIONE",
    "IN_PROGRESS": "IN_LAVORAZIONE",
    "EVASO": "EVASO",
    "FULFILLED": "EVASO",
    "NON_EVASO": "NON_EVASO",
    "UNFULFILLED": "NON_EVASO",
}


def _now() -> str:
    return os.getenv("STUB_FIXED_NOW", "2025-09-24T10:00:00Z")


def _canonical_push_stage(stage: str) -> str:
    return _PUSH_STAGE_ALIASES.get(stage.upper(), stage)


def _canonical_pull_stage(stage: str) -> str:
    return _PULL_STAGE_ALIASES.get(stage.upper(), stage)


def _canonical_stage(pipeline: PipelineTypeLiteral, stage: str) -> str:
    if pipeline == "PULL":
        return _canonical_pull_stage(stage)
    return _canonical_push_stage(stage)


def _bootstrap_memberships() -> list[_MembershipState]:
    registry: dict[tuple[str, PipelineTypeLiteral], _MembershipState] = {}
    for lead in _leads:
        key = (lead.contactId, "PUSH")
        stage = _canonical_push_stage(lead.status)
        registry[key] = _MembershipState(
            id=f"mb_{lead.id}",
            contactId=lead.contactId,
            pipeline="PUSH",
            stage=stage,
            isActive=stage not in {"PERSO", "ATTIVO"},
            activatedAt=lead.createdAt,
        )
    for item in _pull_pipeline:
        key = (item.contactId, "PULL")
        stage = _canonical_pull_stage(item.status)
        registry[key] = _MembershipState(
            id=f"mb_{item.id}",
            contactId=item.contactId,
            pipeline="PULL",
            stage=stage,
            isActive=True,
            activatedAt=item.createdAt,
        )
        push_key = (item.contactId, "PUSH")
        push_membership = registry.get(push_key)
        if push_membership and push_membership.isActive:
            push_membership.isActive = False
            push_membership.deactivatedAt = item.createdAt
    return list(registry.values())


_pipeline_memberships = _bootstrap_memberships()


def _get_membership(contact_id: str, pipeline: PipelineTypeLiteral) -> Optional[_MembershipState]:
    for membership in _pipeline_memberships:
        if membership.contactId == contact_id and membership.pipeline == pipeline:
            return membership
    return None


def _serialize_membership(record: _MembershipState) -> MembershipInfo:
    return MembershipInfo(
        pipeline=record.pipeline,
        stage=record.stage,
        isActive=record.isActive,
        activatedAt=record.activatedAt,
        deactivatedAt=record.deactivatedAt,
    )


def _ensure_membership_available(contact_id: str, pipeline: PipelineTypeLiteral) -> None:
    membership = _get_membership(contact_id, pipeline)
    if membership and membership.isActive:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Il contatto risulta già attivo nella pipeline selezionata.",
        )


def _touch_membership(
    contact_id: str,
    pipeline: PipelineTypeLiteral,
    *,
    stage: Optional[str] = None,
    is_active: Optional[bool] = None,
    timestamp: Optional[str] = None,
) -> _MembershipState:
    membership = _get_membership(contact_id, pipeline)
    moment = timestamp or _now()
    if membership is None:
        membership = _MembershipState(
            id=f"mb_{uuid4().hex[:6]}",
            contactId=contact_id,
            pipeline=pipeline,
            stage=_canonical_stage(pipeline, stage or ""),
            isActive=is_active if is_active is not None else True,
            activatedAt=moment,
        )
        _pipeline_memberships.append(membership)
        return membership

    if stage is not None:
        membership.stage = _canonical_stage(pipeline, stage)
    if is_active is not None:
        membership.isActive = is_active
        if is_active:
            membership.activatedAt = moment
            membership.deactivatedAt = None
        else:
            membership.deactivatedAt = moment
    return membership


def _record_status_history(
    *,
    contact_id: str,
    pipeline: PipelineTypeLiteral,
    stage: Optional[str],
    from_status: Optional[str],
    to_status: Optional[str],
    note: Optional[str],
) -> ContactStatusHistoryEntry:
    entry = ContactStatusHistoryEntry(
        id=f"hst_{uuid4().hex[:8]}",
        contactId=contact_id,
        changedByUserId=None,
        fromStatus=from_status,
        toStatus=to_status,
        pipelineType=pipeline,
        stage=stage,
        note=note,
        createdAt=_now(),
    )
    _status_history.insert(0, entry)
    return entry


def _append_journal_entry(
    *,
    contact_id: str,
    pipeline: PipelineTypeLiteral,
    from_stage: Optional[str],
    to_stage: Optional[str],
    note: Optional[str],
) -> None:
    create_journal(
        JournalCreatePayload(
            contactId=contact_id,
            pipeline=pipeline,
            kind="STAGE_CHANGE",
            actor="Sistema CRM",
            fromStage=from_stage,
            toStage=to_stage,
            note=note,
            performedAt=_now(),
        )
    )


def _update_contact_tags(contact_id: str, *, add: Iterable[str] = (), remove: Iterable[str] = ()) -> list[str]:
    index = _get_contact_index(contact_id)
    contact = _contacts[index]
    tags = [tag for tag in contact.tags if tag not in set(remove)]
    existing = set(tags)
    for tag in add:
        if tag not in existing:
            tags.append(tag)
            existing.add(tag)
    payload = contact.model_dump()
    payload["tags"] = tags
    payload["updatedAt"] = _now()
    payload["isActive"] = payload.get("isActive", False) or ("CLIENTE_ATTIVO" in tags)
    _contacts[index] = Contact(**payload)
    return tags
def _format_user_name(user_id: str) -> str:
    mapping = {
        "user-francesco": "Francesco Butera",
        "user-john": "John Sforza",
        "user-ivan": "Ivan Cernetti",
        "user-alex": "Alexis Salgado",
    }
    return mapping.get(user_id, user_id)


def _compute_push_summary() -> dict:
    stage_counts = {stage: 0 for stage in _PUSH_STAGE_ORDER}
    weighted = 0.0
    forecast = 0.0
    for lead in _leads:
        current_status = lead.status
        stage_counts[current_status] = stage_counts.get(current_status, 0) + 1
        value = lead.value.amount
        probability = _PUSH_STAGE_PROBABILITY.get(current_status, 0)
        weighted += value * probability
        if current_status in {"CONFERMA", "ATTIVO"}:
            forecast += value
    return {
        "totalLeads": len(_leads),
        "weightedPipeline": round(weighted, 2),
        "forecastNext90Days": round(forecast, 2),
        "stageCounts": stage_counts,
    }


def _compute_push_metrics() -> list[dict]:
    metrics = []
    for stage in _PUSH_STAGE_ORDER:
        leads = [lead for lead in _leads if lead.status == stage]
        total_value = sum(lead.value.amount for lead in leads)
        metrics.append(
            {
                "stage": stage,
                "leadCount": len(leads),
                "totalValue": total_value,
                "conversionRate": _PUSH_STAGE_PROBABILITY.get(stage, 0),
            }
        )
    return metrics


def _compute_pull_summary() -> dict:
    stage_counts = {
        "NUOVO_ORDINE": 0,
        "IN_LAVORAZIONE": 0,
        "EVASO": 0,
        "NON_EVASO": 0,
    }
    for item in _pull_pipeline:
        stage_counts[item.status] = stage_counts.get(item.status, 0) + 1
    total = len(_pull_pipeline)
    fulfilled = stage_counts["EVASO"]
    return {
        "totalClients": total,
        "fulfilledRatio": 0 if total == 0 else fulfilled / total,
        "openOrders": total - fulfilled,
        "stageCounts": stage_counts,
    }


def _compute_pull_metrics() -> list[dict]:
    aggregates: dict[PullPipelineStatus, dict[str, float]] = {
        "NUOVO_ORDINE": {"count": 0, "value": 0.0},
        "IN_LAVORAZIONE": {"count": 0, "value": 0.0},
        "EVASO": {"count": 0, "value": 0.0},
        "NON_EVASO": {"count": 0, "value": 0.0},
    }
    for item in _pull_pipeline:
        bucket = aggregates[item.status]
        bucket["count"] += 1
        bucket["value"] += item.expectedValue or 0
    return [
        {
            "status": status,
            "clientCount": int(data["count"]),
            "totalValue": round(data["value"], 2),
        }
        for status, data in aggregates.items()
    ]


def _set_contact_active(contact_id: str, is_active: bool) -> None:
    for index, contact in enumerate(_contacts):
        if contact.id == contact_id:
            payload = contact.model_dump()
            payload["isActive"] = is_active
            _contacts[index] = Contact(**payload)
            return


def _matches_filter(contact: Contact, **filters: object) -> bool:
    q = filters.get("q")
    if isinstance(q, str) and q.strip():
        haystack = " ".join(
            filter(
                None,
                [
                    contact.firstName,
                    contact.lastName,
                    contact.email,
                    contact.company,
                ],
            )
        ).lower()
        if q.lower() not in haystack:
            return False
    region = filters.get("region")
    if isinstance(region, str) and region and contact.region != region:
        return False
    province = filters.get("province")
    if isinstance(province, str) and province and contact.province != province:
        return False
    territory = filters.get("territory")
    if isinstance(territory, str) and territory and contact.territory != territory:
        return False
    owner_id = filters.get("ownerId")
    if isinstance(owner_id, str) and owner_id and contact.ownerId != owner_id:
        return False
    segment = filters.get("segment")
    if isinstance(segment, str) and segment and contact.rfm and contact.rfm.segment != segment:
        return False
    cluster_clienti = filters.get("clusterClienti")
    if (
        isinstance(cluster_clienti, str)
        and cluster_clienti
        and contact.clusters
        and contact.clusters.clienti != cluster_clienti
    ):
        return False
    cluster_prodotti = filters.get("clusterProdotti")
    if (
        isinstance(cluster_prodotti, str)
        and cluster_prodotti
        and contact.clusters
        and contact.clusters.prodotti != cluster_prodotti
    ):
        return False
    tags = filters.get("tags")
    if tags:
        requested = {tag.lower() for tag in tags}
        contact_tags = {tag.lower() for tag in contact.tags}
        if not requested.issubset(contact_tags):
            return False
    return True


@router.get("/contacts", response_model=ContactListResponse)
def list_contacts(
    page: int = Query(1, ge=1),
    pageSize: int = Query(25, ge=1, le=100),
    q: Optional[str] = None,
    region: Optional[str] = None,
    province: Optional[str] = None,
    tags: Optional[list[str]] = Query(default=None),
    segment: Optional[str] = Query(default=None, alias="rfm.segment"),
    cluster_clienti: Optional[str] = Query(default=None, alias="clusters.clienti"),
    cluster_prodotti: Optional[str] = Query(default=None, alias="clusters.prodotti"),
    ownerId: Optional[str] = None,
    territory: Optional[str] = None,
    sort: Optional[str] = None,
):
    filtered = [
        contact
        for contact in _contacts
        if _matches_filter(
            contact,
            q=q,
            region=region,
            province=province,
            tags=tags,
            segment=segment,
            clusterClienti=cluster_clienti,
            clusterProdotti=cluster_prodotti,
            ownerId=ownerId,
            territory=territory,
        )
    ]

    if sort:
        try:
            field, direction = sort.split(":", maxsplit=1)
        except ValueError:
            field, direction = sort, "asc"
        reverse = direction.lower() == "desc"
        filtered.sort(key=lambda contact: getattr(contact, field, ""), reverse=reverse)
    else:
        filtered.sort(key=lambda contact: contact.lastName)

    start = (page - 1) * pageSize
    end = start + pageSize
    return ContactListResponse(
        items=filtered[start:end], page=page, pageSize=pageSize, total=len(filtered)
    )


@router.post("/contacts", response_model=Contact, status_code=201)
def create_contact(payload: ContactCreate):
    new_id = f"ct_{uuid4().hex[:6]}"
    now = os.getenv("STUB_FIXED_NOW", "2025-09-24T10:00:00Z")
    data = payload.model_dump()
    if "isActive" not in data or data["isActive"] is None:
        data["isActive"] = False
    contact = Contact(id=new_id, updatedAt=now, **data)
    _contacts.append(contact)
    return contact


def _get_contact_index(contact_id: str) -> int:
    for index, contact in enumerate(_contacts):
        if contact.id == contact_id:
            return index
    raise HTTPException(status_code=404, detail="Contatto non trovato")


@router.get("/contacts/{contact_id}", response_model=Contact)
def get_contact(contact_id: str):
    index = _get_contact_index(contact_id)
    return _contacts[index]


@router.patch("/contacts/{contact_id}", response_model=Contact)
def update_contact(contact_id: str, payload: ContactUpdate):
    index = _get_contact_index(contact_id)
    current = _contacts[index]
    updated_data = current.model_dump()
    patch = payload.model_dump(exclude_unset=True)

    if "tags" in patch and patch["tags"] is None:
        updated_data["tags"] = []
        patch.pop("tags")

    if "rfm" in patch:
        rfm_payload = patch["rfm"]
        if rfm_payload is None:
            updated_data["rfm"] = None
        else:
            base = updated_data.get("rfm") or {}
            base.update(rfm_payload)
            updated_data["rfm"] = RfmScore(**base)
        patch.pop("rfm")

    if "clusters" in patch:
        clusters_payload = patch["clusters"]
        if clusters_payload is None:
            updated_data["clusters"] = None
        else:
            base = updated_data.get("clusters") or {}
            base.update(clusters_payload)
            updated_data["clusters"] = ClusterTags(**base)
        patch.pop("clusters")

    updated_data.update(patch)
    updated_data["updatedAt"] = os.getenv("STUB_FIXED_NOW", "2025-09-24T10:00:00Z")

    updated_contact = Contact(**updated_data)
    _contacts[index] = updated_contact
    return updated_contact


@router.delete("/contacts/{contact_id}", status_code=204)
def delete_contact(contact_id: str):
    index = _get_contact_index(contact_id)
    contact = _contacts.pop(index)
    archived = contact.model_dump()
    archived["deletedAt"] = os.getenv("STUB_FIXED_NOW", "2025-09-24T10:00:00Z")
    _archived_contacts.append(archived)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/leads", response_model=list[Lead])
def list_leads(
    ownerId: Optional[str] = None,
    territory: Optional[str] = None,
    stage: Optional[LeadStage] = None,
    q: Optional[str] = None,
):
    leads = _leads
    if ownerId:
        leads = [lead for lead in leads if lead.ownerId == ownerId]
    if territory:
        leads = [lead for lead in leads if lead.territory == territory]
    if stage:
        leads = [lead for lead in leads if lead.stage == stage]
    if q:
        q_lower = q.lower()
        leads = [lead for lead in leads if q_lower in lead.title.lower()]
    return leads


@router.get("/leads/{lead_id}", response_model=Lead)
def get_lead(lead_id: str):
    for lead in _leads:
        if lead.id == lead_id:
            return lead
    raise HTTPException(status_code=404, detail="Lead non trovato")


@router.post("/leads", response_model=Lead, status_code=201)
def create_lead(payload: LeadCreate):
    if not any(contact.id == payload.contactId for contact in _contacts):
        raise HTTPException(status_code=400, detail="Contatto non valido")
    _ensure_membership_available(payload.contactId, "PUSH")
    new_id = f"ld_{uuid4().hex[:6]}"
    lead = Lead(
        id=new_id,
        contactId=payload.contactId,
        ownerId=payload.ownerId,
        territory=payload.territory,
        title=payload.title,
        stage="NUOVI",
        status="NUOVI",
        value=LeadValue(amount=payload.amount, currency=payload.currency),
        probability=0.05,
        notes=payload.notes,
        createdAt=os.getenv("STUB_FIXED_NOW", "2025-09-24T10:00:00Z"),
        updatedAt=os.getenv("STUB_FIXED_NOW", "2025-09-24T10:00:00Z"),
        timeline=[],
        reminder=LeadReminder(nextAt=None, snoozedUntil=None),
    )
    _leads.append(lead)
    _touch_membership(lead.contactId, "PUSH", stage=lead.stage, is_active=True, timestamp=lead.createdAt)
    return lead


@router.patch("/leads/{lead_id}", response_model=Lead)
def update_lead(lead_id: str, payload: LeadUpdate):
    for index, lead in enumerate(_leads):
        if lead.id == lead_id:
            updated_data = lead.model_dump()
            patch = payload.model_dump(exclude_none=True)
            if "value" in patch and patch["value"] is not None:
                patch["value"] = LeadValue(**patch["value"])
            if "timeline" in patch and patch["timeline"] is not None:
                patch["timeline"] = [LeadTimelineEvent(**event) for event in patch["timeline"]]
            if "stage" in patch and patch["stage"] is not None and "status" not in patch:
                patch["status"] = patch["stage"]
            if "status" in patch and patch["status"] is not None and "stage" not in patch:
                patch["stage"] = patch["status"]
            updated_data.update(patch)
            updated_data["updatedAt"] = os.getenv(
                "STUB_FIXED_NOW", "2025-09-24T10:00:00Z"
            )
            updated_lead = Lead(**updated_data)
            _leads[index] = updated_lead
            _touch_membership(
                updated_lead.contactId,
                "PUSH",
                stage=updated_lead.stage,
                is_active=updated_lead.stage not in {"PERSO", "ATTIVO"},
                timestamp=updated_lead.updatedAt,
            )
            if updated_lead.stage == "ATTIVO":
                _set_contact_active(updated_lead.contactId, True)
            elif updated_lead.stage == "PERSO":
                _set_contact_active(updated_lead.contactId, False)
            return updated_lead
    raise HTTPException(status_code=404, detail="Lead non trovato")


@router.patch("/leads/{lead_id}/stage", response_model=Lead)
def update_lead_stage(lead_id: str, payload: LeadStageUpdate | None = None, stage: LeadStage | None = None):
    new_stage = stage or (payload.stage if payload else None)
    if new_stage is None:
        raise HTTPException(status_code=400, detail="Stage non fornito")
    return update_lead(lead_id, LeadUpdate(stage=new_stage, status=new_stage))


@router.get("/pipeline/pull", response_model=list[PullPipelineItem])
def list_pull_pipeline():
    return _pull_pipeline


@router.patch("/pipeline/pull/{item_id}", response_model=PullPipelineItem)
def update_pull_pipeline(item_id: str, payload: PullPipelineStageUpdate):
    if payload.itemId and payload.itemId != item_id:
        raise HTTPException(status_code=400, detail="Identificativo pipeline non coerente")
    status = payload.status
    for index, item in enumerate(_pull_pipeline):
        if item.id == item_id:
            data = item.model_dump()
            canonical_status = _canonical_pull_stage(status)
            data["status"] = canonical_status
            data["updatedAt"] = os.getenv("STUB_FIXED_NOW", "2025-09-24T10:00:00Z")
            updated = PullPipelineItem(**data)
            _pull_pipeline[index] = updated
            _touch_membership(
                updated.contactId,
                "PULL",
                stage=updated.status,
                is_active=True,
                timestamp=updated.updatedAt,
            )
            return updated
    raise HTTPException(status_code=404, detail="Elemento pipeline non trovato")


@router.post("/pipeline", response_model=dict)
def create_pipeline_entry(payload: PipelineEntryCreate):
    contact = next((item for item in _contacts if item.id == payload.contactId), None)
    if not contact:
        raise HTTPException(status_code=404, detail="Contatto non trovato")
    if payload.pipeline == "PULL":
        _ensure_membership_available(contact.id, "PULL")
        now = os.getenv("STUB_FIXED_NOW", "2025-09-24T10:00:00Z")
        item = PullPipelineItem(
            id=f"pl_{uuid4().hex[:6]}",
            contactId=contact.id,
            contactName=f"{contact.firstName} {contact.lastName}",
            ownerId=payload.ownerId,
            ownerName=_format_user_name(payload.ownerId),
            territory=payload.territory,
            status="NUOVO_ORDINE",
            expectedValue=payload.expectedValue or contact.lifetimeValue or 0,
            lastOrderDate=contact.lastOrderDate,
            notes="Creato manualmente dalla rubrica",
            createdAt=now,
            updatedAt=now,
        )
        _pull_pipeline.insert(0, item)
        _touch_membership(contact.id, "PULL", stage=item.status, is_active=True, timestamp=now)
        _set_contact_active(contact.id, True)
        return {"pipeline": "PULL", "item": item}

    _ensure_membership_available(contact.id, "PUSH")
    lead_payload = LeadCreate(
        contactId=contact.id,
        ownerId=payload.ownerId,
        territory=payload.territory,
        title=payload.title or f"{contact.company or contact.firstName} - Opportunità",
        amount=payload.amount or contact.lifetimeValue or 0,
    )
    lead = create_lead(lead_payload)
    return {"pipeline": "PUSH", "lead": lead}


@router.post("/pipeline/promote", response_model=PromoteResponse)
def promote_pipeline(payload: PromoteRequest):
    if payload.fromPipeline != "PUSH" or payload.toPipeline != "PULL":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="La promozione supporta esclusivamente il passaggio da PUSH a PULL.",
        )

    contact = next((item for item in _contacts if item.id == payload.contactId), None)
    if not contact:
        raise HTTPException(status_code=404, detail="Contatto non trovato")

    from_stage = _canonical_push_stage(payload.fromStage)
    to_stage = _canonical_pull_stage(payload.toStage)

    push_membership = _get_membership(payload.contactId, "PUSH")
    if push_membership is None or not push_membership.isActive:
        raise HTTPException(status_code=404, detail="Membership PUSH non trovata o inattiva.")
    if _canonical_push_stage(push_membership.stage) != from_stage:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Lo stage corrente non coincide con la richiesta di promozione.",
        )

    destination_membership = _get_membership(payload.contactId, "PULL")
    if destination_membership and destination_membership.isActive:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Il contatto risulta già attivo nella pipeline selezionata.",
        )

    updated_lead: Optional[Lead] = None
    for lead in _leads:
        if lead.contactId == payload.contactId:
            updated_lead = update_lead_stage(lead.id, "ATTIVO")
            break

    now = _now()
    _touch_membership(payload.contactId, "PUSH", stage=from_stage, is_active=False, timestamp=now)

    owner_id = updated_lead.ownerId if updated_lead else contact.ownerId
    territory = updated_lead.territory if updated_lead else contact.territory
    expected_value = (
        updated_lead.value.amount if updated_lead else contact.lifetimeValue or 0.0
    )

    pull_item = PullPipelineItem(
        id=f"pl_{uuid4().hex[:6]}",
        contactId=payload.contactId,
        contactName=f"{contact.firstName} {contact.lastName}",
        ownerId=owner_id,
        ownerName=_format_user_name(owner_id),
        territory=territory,
        status=to_stage,
        expectedValue=expected_value,
        lastOrderDate=contact.lastOrderDate,
        notes=payload.note or "Promosso automaticamente dalla pipeline PUSH",
        createdAt=now,
        updatedAt=now,
    )
    _pull_pipeline.insert(0, pull_item)
    membership = _touch_membership(payload.contactId, "PULL", stage=to_stage, is_active=True, timestamp=now)

    previous_tags = list(contact.tags)
    previous_status = "PROSPECT" if "PROSPECT" in previous_tags else None
    updated_tags = _update_contact_tags(
        payload.contactId,
        add=["CLIENTE_ATTIVO"],
        remove=["PROSPECT"],
    )
    _set_contact_active(payload.contactId, True)

    history_entry = _record_status_history(
        contact_id=payload.contactId,
        pipeline="PULL",
        stage=to_stage,
        from_status=previous_status,
        to_status="CLIENTE_ATTIVO",
        note=payload.note,
    )

    _append_journal_entry(
        contact_id=payload.contactId,
        pipeline="PUSH",
        from_stage=from_stage,
        to_stage="ATTIVO",
        note=payload.note or "Promozione verso pipeline PULL",
    )
    _append_journal_entry(
        contact_id=payload.contactId,
        pipeline="PULL",
        from_stage=None,
        to_stage=to_stage,
        note="Ingresso nella pipeline PULL",
    )

    return PromoteResponse(
        contactId=payload.contactId,
        pipeline="PULL",
        stage=to_stage,
        tags=updated_tags,
        membership=_serialize_membership(membership),
        historyEntry=history_entry,
    )


@router.post("/pipeline/archive", response_model=ArchiveResponse)
def archive_pipeline(
    payload: ArchiveRequest,
    response: Response,
    x_role: Optional[str] = Header(default=None, alias="X-Role"),
):
    role = (x_role or "").upper()
    if role not in _ALLOWED_ARCHIVE_ROLES:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Non hai i permessi per archiviare. Richiesta inviata per approvazione.",
        )

    canonical_stage = _canonical_stage(payload.pipeline, payload.stage)
    allowed_stages = _ALLOWED_ARCHIVE_STAGES[payload.pipeline]
    if canonical_stage not in allowed_stages:
        stages = ", ".join(sorted(allowed_stages))
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Archiviazione consentita solo negli stage: {stages}.",
        )

    membership = _get_membership(payload.contactId, payload.pipeline)
    if membership is None:
        raise HTTPException(status_code=404, detail="Membership non trovata")
    if _canonical_stage(payload.pipeline, membership.stage) != canonical_stage:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Lo stage corrente non coincide con la richiesta di archiviazione.",
        )

    contact_index = _get_contact_index(payload.contactId)
    contact = _contacts[contact_index]
    before_tags = list(contact.tags)
    before_status = "CLIENTE_ATTIVO" if "CLIENTE_ATTIVO" in before_tags else None

    requires_approval = role != "CEO"
    if requires_approval:
        response.status_code = status.HTTP_202_ACCEPTED

    note_for_history = (
        f"Richiesta archiviazione in approvazione: {payload.reason}"
        if requires_approval
        else payload.reason
    )
    to_status = "IN_APPROVAZIONE_ARCHIVIAZIONE" if requires_approval else "ARCHIVIATO"

    updated_tags = list(contact.tags)
    if not requires_approval:
        _touch_membership(
            payload.contactId,
            payload.pipeline,
            stage=canonical_stage,
            is_active=False,
            timestamp=_now(),
        )
        if payload.pipeline == "PUSH":
            for index, lead in enumerate(_leads):
                if lead.contactId == payload.contactId:
                    _leads.pop(index)
                    break
        else:
            for index, item in enumerate(_pull_pipeline):
                if item.contactId == payload.contactId:
                    _pull_pipeline.pop(index)
                    break
        if payload.pipeline == "PULL" or canonical_stage == "ATTIVO":
            updated_tags = _update_contact_tags(payload.contactId, remove=["CLIENTE_ATTIVO"])
        else:
            updated_tags = list(contact.tags)

    history_entry = _record_status_history(
        contact_id=payload.contactId,
        pipeline=payload.pipeline,
        stage=canonical_stage,
        from_status=before_status,
        to_status=to_status,
        note=note_for_history,
    )

    _append_journal_entry(
        contact_id=payload.contactId,
        pipeline=payload.pipeline,
        from_stage=canonical_stage,
        to_stage="ARCHIVIATO" if not requires_approval else canonical_stage,
        note=payload.reason,
    )

    membership_state = _get_membership(payload.contactId, payload.pipeline)
    membership_info = (
        _serialize_membership(membership_state) if membership_state else None
    )

    return ArchiveResponse(
        contactId=payload.contactId,
        pipeline=payload.pipeline,
        stage=canonical_stage,
        requiresApproval=requires_approval,
        membership=membership_info,
        historyEntry=history_entry,
    )


@router.get("/pipeline/membership", response_model=MembershipResponse)
def get_pipeline_membership(contactId: str = Query(...)):
    memberships = [
        _serialize_membership(item)
        for item in _pipeline_memberships
        if item.contactId == contactId
    ]
    return MembershipResponse(contactId=contactId, memberships=memberships)


@router.get("/permissions/me", response_model=PermissionFlags)
def get_my_permissions(x_role: Optional[str] = Header(default=None, alias="X-Role")):
    role = (x_role or "").upper()
    return PermissionFlags(
        canArchive=role in _ALLOWED_ARCHIVE_ROLES,
        canTransition=True,
    )


@router.get("/journal", response_model=list[JournalEntry])
def list_journal(
    contactId: Optional[str] = Query(default=None),
    pipeline: Optional[PipelineType] = Query(default=None),
):
    def _performed_at(entry: JournalEntry) -> datetime:
        raw = entry.performedAt
        return datetime.fromisoformat(raw.replace('Z', '+00:00'))

    entries = sorted(
        _journal_entries,
        key=_performed_at,
        reverse=True,
    )
    if contactId:
        entries = [entry for entry in entries if entry.contactId == contactId]
    if pipeline:
        entries = [entry for entry in entries if entry.pipeline == pipeline]
    return entries


@router.post("/journal", response_model=JournalEntry, status_code=status.HTTP_201_CREATED)
def create_journal(payload: JournalCreatePayload):
    now = os.getenv("STUB_FIXED_NOW", "2025-09-24T10:00:00Z")
    performed_at = payload.performedAt or now
    entry = JournalEntry(
        id=f"jr_{uuid4().hex[:6]}",
        contactId=payload.contactId,
        pipeline=payload.pipeline,
        kind=payload.kind,
        performedAt=performed_at,
        actor=payload.actor,
        fromStage=payload.fromStage,
        toStage=payload.toStage,
        note=payload.note,
    )
    _journal_entries.insert(0, entry)
    _journal_entries.sort(
        key=lambda item: datetime.fromisoformat(item.performedAt.replace('Z', '+00:00')),
        reverse=True,
    )
    return entry


@router.get("/orders", response_model=list[Order])
def list_orders(status: Optional[OrderStatus] = None, contactId: Optional[str] = None):
    orders = _orders
    if status:
        orders = [order for order in orders if order.status == status]
    if contactId:
        orders = [order for order in orders if order.contactId == contactId]
    return orders


@router.post("/orders", response_model=Order, status_code=201)
def create_order(order: OrderCreate):
    subtotal = sum(line.qty * line.unitPrice for line in order.lines)
    vat_pct = 22
    vat = subtotal * vat_pct / 100
    grand_total = subtotal + vat
    new_id = f"ord_{uuid4().hex[:6]}"
    now = os.getenv("STUB_FIXED_NOW", "2025-09-24T10:00:00Z")
    created_order = Order(
        id=new_id,
        contactId=order.contactId,
        ownerId=order.ownerId,
        territory=order.territory,
        status=order.status,
        items=[
            OrderItem(
                sku=line.sku,
                name=line.name or line.sku,
                qty=line.qty,
                unitPrice=line.unitPrice,
            )
            for line in order.lines
        ],
        totals=OrderTotals(subtotal=subtotal, vatPct=vat_pct, vat=vat, grandTotal=grand_total),
        history=[{"at": now, "status": order.status}],
        createdAt=order.orderDate or now,
        updatedAt=now,
    )
    _orders.append(created_order)
    return created_order


@router.get("/accounts/snapshots", response_model=list[AccountSnapshot])
def list_account_snapshots(territory: Optional[Territory] = None):
    if territory:
        return [account for account in _accounts if account.territory == territory]
    return _accounts
