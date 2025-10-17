"""Endpoints to manage archive workflows for contacts."""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Body, Depends, Header, HTTPException
from prisma import Prisma

from ..dependencies import get_actor_context, get_prisma_client, permissions_bypass
from ..models.pipeline_domain import (
    ArchiveActionResponse,
    ArchiveDecisionPayload,
    ArchiveRequestPayload,
)
from ..services.permissions import ActorContext
from ..services.pipeline_service import PipelineService, PipelineServiceError

router = APIRouter(prefix="/contacts", tags=["Contacts"])


async def get_pipeline_service(
    prisma: Prisma = Depends(get_prisma_client),
    bypass: bool = Depends(permissions_bypass),
) -> PipelineService:
    return PipelineService(prisma, permissions_bypass=bypass)


@router.post("/{contact_id}/archive", response_model=ArchiveActionResponse)
async def archive_contact(
    contact_id: str,
    payload: ArchiveRequestPayload,
    service: PipelineService = Depends(get_pipeline_service),
    actor: ActorContext = Depends(get_actor_context),
    actor_id: str | None = Header(None, alias="X-Actor-Id"),
):
    if not actor_id:
        raise HTTPException(status_code=422, detail="Header X-Actor-Id mancante.")
    try:
        result = await service.archive_contact(
            contact_id=contact_id,
            outcome=payload.outcome,
            reason=payload.reason,
            note=payload.note,
            actor=actor,
            actor_id=actor_id,
        )
    except PipelineServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc

    return ArchiveActionResponse(**result.payload)


@router.post("/{contact_id}/archive/approve", response_model=ArchiveActionResponse)
async def approve_archive_request(
    contact_id: str,
    payload: Optional[ArchiveDecisionPayload] = Body(default=None),
    service: PipelineService = Depends(get_pipeline_service),
    actor: ActorContext = Depends(get_actor_context),
    actor_id: str | None = Header(None, alias="X-Actor-Id"),
):
    if not actor_id:
        raise HTTPException(status_code=422, detail="Header X-Actor-Id mancante.")
    try:
        result = await service.approve_archive(
            contact_id=contact_id,
            request_id=payload.request_id if payload else None,
            actor=actor,
            note=payload.note if payload else None,
            actor_id=actor_id,
        )
    except PipelineServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc

    return ArchiveActionResponse(**result.payload)


@router.post("/{contact_id}/archive/reject", response_model=ArchiveActionResponse)
async def reject_archive_request(
    contact_id: str,
    payload: Optional[ArchiveDecisionPayload] = Body(default=None),
    service: PipelineService = Depends(get_pipeline_service),
    actor: ActorContext = Depends(get_actor_context),
    actor_id: str | None = Header(None, alias="X-Actor-Id"),
):
    if not actor_id:
        raise HTTPException(status_code=422, detail="Header X-Actor-Id mancante.")
    try:
        result = await service.reject_archive(
            contact_id=contact_id,
            request_id=payload.request_id if payload else None,
            actor=actor,
            note=payload.note if payload else None,
            actor_id=actor_id,
        )
    except PipelineServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc

    return ArchiveActionResponse(**result.payload)
