from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Literal, Optional
from uuid import uuid4

from fastapi import APIRouter, HTTPException, Query, Response, status
from pydantic import BaseModel, EmailStr, Field

DATA_DIR = Path(__file__).resolve().parent.parent / "stubs"

LeadStage = Literal["NEW", "QUALIFY", "NEGOTIATE", "CONFIRM", "WON", "LOST"]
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


class ContactCreate(ContactBase):
    ownerId: str
    territory: Territory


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
    value: Optional[LeadValue] = None
    timeline: Optional[list[LeadTimelineEvent]] = None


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
_leads: list[Lead] = [Lead(**item) for item in _load_fixture("crm_leads")]
_orders: list[Order] = [Order(**item) for item in _load_fixture("crm_orders")]
_accounts: list[AccountSnapshot] = [
    AccountSnapshot(**item) for item in _load_fixture("crm_account_snapshots")
]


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
    contact = Contact(id=new_id, updatedAt=now, **payload.model_dump())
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
    new_id = f"ld_{uuid4().hex[:6]}"
    lead = Lead(
        id=new_id,
        contactId=payload.contactId,
        ownerId=payload.ownerId,
        territory=payload.territory,
        title=payload.title,
        stage="NEW",
        value=LeadValue(amount=payload.amount, currency=payload.currency),
        probability=0.05,
        notes=payload.notes,
        createdAt=os.getenv("STUB_FIXED_NOW", "2025-09-24T10:00:00Z"),
        updatedAt=os.getenv("STUB_FIXED_NOW", "2025-09-24T10:00:00Z"),
        timeline=[],
        reminder=LeadReminder(nextAt=None, snoozedUntil=None),
    )
    _leads.append(lead)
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
            updated_data.update(patch)
            updated_data["updatedAt"] = os.getenv(
                "STUB_FIXED_NOW", "2025-09-24T10:00:00Z"
            )
            updated_lead = Lead(**updated_data)
            _leads[index] = updated_lead
            return updated_lead
    raise HTTPException(status_code=404, detail="Lead non trovato")


@router.patch("/leads/{lead_id}/stage", response_model=Lead)
def update_lead_stage(lead_id: str, stage: LeadStage):
    return update_lead(lead_id, LeadUpdate(stage=stage))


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
