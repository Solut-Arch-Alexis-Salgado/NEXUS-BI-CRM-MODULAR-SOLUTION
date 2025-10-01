"""Pydantic models shared across CRM routers."""

from .pipeline import (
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

__all__ = [
    "ArchiveRequest",
    "ArchiveResponse",
    "ContactStatusHistoryEntry",
    "MembershipInfo",
    "MembershipResponse",
    "PermissionFlags",
    "PipelineTypeLiteral",
    "PromoteRequest",
    "PromoteResponse",
]
