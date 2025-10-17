"""HTTP endpoints for pipeline promotions and transitions."""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, Header, HTTPException, status
from prisma import Prisma
from prisma.enums import PipelineType

from ..dependencies import get_prisma_client, get_actor_context, permissions_bypass
from ..models.pipeline_domain import (
    PromotionRequest,
    PromotionResponse,
    TransitionRequest,
    TransitionResponse,
)
from ..services.permissions import ActorContext
from ..services.pipeline_service import PipelineService, PipelineServiceError

router = APIRouter(prefix="/pipeline", tags=["Pipeline"])


async def get_pipeline_service(
    prisma: Prisma = Depends(get_prisma_client),
    bypass: bool = Depends(permissions_bypass),
) -> PipelineService:
    return PipelineService(prisma, permissions_bypass=bypass)


def _pipeline_type(value: str, field: str) -> PipelineType:
    try:
        return PipelineType(value.upper())
    except ValueError as exc:  # pragma: no cover - defensive
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Valore non valido per {field}: {value}",
        ) from exc


@router.post("/promote", response_model=PromotionResponse)
async def promote_contact(
    payload: PromotionRequest,
    service: PipelineService = Depends(get_pipeline_service),
    actor: ActorContext = Depends(get_actor_context),
    idempotency_key: str = Header(..., alias="Idempotency-Key"),
    actor_id: str | None = Header(None, alias="X-Actor-Id"),
):
    if not actor_id:
        raise HTTPException(status_code=422, detail="Header X-Actor-Id mancante.")
    try:
        result = await service.promote_push_to_pull(
            contact_id=payload.contact_id,
            from_pipeline=_pipeline_type(payload.from_pipeline, "from_pipeline"),
            from_stage=payload.from_stage,
            to_pipeline=_pipeline_type(payload.to_pipeline, "to_pipeline"),
            to_stage=payload.to_stage,
            note=payload.note,
            actor=actor,
            actor_id=actor_id,
            idempotency_key=idempotency_key,
        )
    except PipelineServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc

    return PromotionResponse(**result.payload)


@router.post("/transition", response_model=TransitionResponse)
async def transition_stage(
    payload: TransitionRequest,
    service: PipelineService = Depends(get_pipeline_service),
    actor: ActorContext = Depends(get_actor_context),
    actor_id: str | None = Header(None, alias="X-Actor-Id"),
):
    if not actor_id:
        raise HTTPException(status_code=422, detail="Header X-Actor-Id mancante.")
    try:
        result = await service.transition(
            contact_id=payload.contact_id,
            pipeline_type=_pipeline_type(payload.pipeline_type, "pipeline_type"),
            to_stage=payload.to_stage,
            reason=payload.reason,
            note=payload.notes,
            actor=actor,
            actor_id=actor_id,
        )
    except PipelineServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc

    return TransitionResponse(**result.payload)
