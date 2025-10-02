"""Expose permission matrices to authenticated clients."""

from __future__ import annotations

from fastapi import APIRouter, Depends

from ..dependencies import get_actor_context
from ..models.pipeline_domain import PermissionsResponse
from ..services.permissions import ActorContext

router = APIRouter(tags=["Permissions"])


@router.get("/permissions/me", response_model=PermissionsResponse)
async def read_permissions(actor: ActorContext = Depends(get_actor_context)) -> PermissionsResponse:
    return PermissionsResponse(
        user_id=actor.id,
        role=actor.original_role,
        canonical_role=actor.role,
        permissions=actor.permissions.to_dict(),
    )
