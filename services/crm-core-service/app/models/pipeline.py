"""Pydantic schemas for pipeline membership, promotion and archive flows."""

from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, Field

PipelineTypeLiteral = Literal["PUSH", "PULL"]


class MembershipInfo(BaseModel):
    """Represents the current membership status of a contact inside a pipeline."""

    pipeline: PipelineTypeLiteral
    stage: str
    isActive: bool
    activatedAt: Optional[str] = None
    deactivatedAt: Optional[str] = None


class MembershipResponse(BaseModel):
    """Response payload for membership lookup requests."""

    contactId: str
    memberships: list[MembershipInfo] = Field(default_factory=list)


class ContactStatusHistoryEntry(BaseModel):
    """Single status change entry for the contact history timeline."""

    id: str
    contactId: str
    changedByUserId: Optional[str] = None
    fromStatus: Optional[str] = None
    toStatus: Optional[str] = None
    pipelineType: PipelineTypeLiteral
    stage: Optional[str] = None
    note: Optional[str] = None
    createdAt: str


class PromoteRequest(BaseModel):
    """Payload to promote a contact from a PUSH stage to a PULL stage."""

    contactId: str
    fromPipeline: PipelineTypeLiteral
    fromStage: str
    toPipeline: PipelineTypeLiteral
    toStage: str
    note: Optional[str] = None


class PromoteResponse(BaseModel):
    """Response generated after a successful promotion."""

    contactId: str
    pipeline: PipelineTypeLiteral
    stage: str
    tags: list[str] = Field(default_factory=list)
    membership: MembershipInfo
    historyEntry: ContactStatusHistoryEntry


class ArchiveRequest(BaseModel):
    """Payload to archive a contact from a pipeline stage."""

    contactId: str
    pipeline: PipelineTypeLiteral
    stage: str
    reason: str
    note: Optional[str] = None


class ArchiveResponse(BaseModel):
    """Response returned when an archive action is requested."""

    contactId: str
    pipeline: PipelineTypeLiteral
    stage: str
    requiresApproval: bool = False
    membership: Optional[MembershipInfo] = None
    historyEntry: ContactStatusHistoryEntry


class PermissionFlags(BaseModel):
    """Feature flags derived from the authenticated role."""

    canArchive: bool = False
    canTransition: bool = False
