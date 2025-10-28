"""HTTP endpoints to manage contact pipeline membership."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Header, HTTPException, Response, status
from prisma import Prisma
from prisma.enums import PipelineType

from ..dependencies import get_actor_context, get_prisma_client, permissions_bypass
from ..models.pipeline_domain import (
    ContactMembershipResponse,
    MembershipRequest,
    MembershipUpsertResponse,
)
from ..services.permissions import ActorContext
from ..services.pipeline_service import PipelineService, PipelineServiceError

router = APIRouter(
    prefix="/contacts/{contact_id}/pipeline-membership",
    tags=["Pipeline Membership"],
)


async def get_pipeline_service(
    prisma: Prisma = Depends(get_prisma_client),
    bypass: bool = Depends(permissions_bypass),
) -> PipelineService:
    return PipelineService(prisma, permissions_bypass=bypass)


def _parse_pipeline(value: str, field: str) -> PipelineType:
    try:
        return PipelineType(value.upper())
    except ValueError as exc:  # pragma: no cover - defensive
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Valore non valido per {field}: {value}",
        ) from exc


@router.get(
    "",
    response_model=ContactMembershipResponse,
    response_model_exclude_none=True,
)
async def get_membership(
    contact_id: str,
    service: PipelineService = Depends(get_pipeline_service),
) -> ContactMembershipResponse:
    try:
        payload = await service.get_contact_membership(contact_id)
    except PipelineServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc
    return ContactMembershipResponse(**payload)


@router.post(
    "",
    response_model=MembershipUpsertResponse,
    response_model_exclude_none=True,
)
async def create_membership(
    contact_id: str,
    request: MembershipRequest,
    response: Response,
    service: PipelineService = Depends(get_pipeline_service),
    actor: ActorContext = Depends(get_actor_context),
    actor_id: str | None = Header(None, alias="X-Actor-Id"),
) -> MembershipUpsertResponse:
    if not actor_id:
        raise HTTPException(status_code=400, detail="Header X-Actor-Id mancante.")
    try:
        pipeline = _parse_pipeline(request.pipeline, "pipeline")
        payload = await service.create_contact_membership(
            contact_id=contact_id,
            pipeline=pipeline,
            stage=request.stage,
            actor=actor,
            actor_id=actor_id,
            note=None,
        )
    except PipelineServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc

    response.status_code = status.HTTP_200_OK if payload.get("conflict") else status.HTTP_201_CREATED
    return MembershipUpsertResponse(**payload)
