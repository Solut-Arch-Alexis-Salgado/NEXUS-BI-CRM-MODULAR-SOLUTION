"""Shared FastAPI dependencies for the CRM core service."""

from __future__ import annotations

from fastapi import HTTPException, Request

from prisma import Prisma

from .services.permissions import ActorContext, build_actor_context


async def get_prisma_client(request: Request) -> Prisma:
    """Return the Prisma client attached to the FastAPI application."""

    client: Prisma | None = getattr(request.app.state, "prisma", None)
    if client is None:
        raise HTTPException(status_code=503, detail="Database client non configurato.")
    return client


async def get_actor_context(request: Request) -> ActorContext:
    """Build the ActorContext from the authenticated request."""

    user = getattr(request.state, "user", None)
    if user is None:
        raise HTTPException(status_code=401, detail="Utente non autenticato.")
    if not hasattr(user, "role"):
        raise HTTPException(status_code=500, detail="Profilo utente privo di ruolo.")
    return build_actor_context(user.id, user.role)
