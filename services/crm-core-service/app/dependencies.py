"""Shared FastAPI dependencies for the CRM core service."""

from __future__ import annotations

import os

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
    # Bypass dev: consente di usare l'API senza middleware auth
    if permissions_bypass():
        return build_actor_context("svc-dev", "CEO")

    actor_id = request.headers.get("X-Actor-Id")
    if not actor_id:
        raise HTTPException(status_code=422, detail="Header X-Actor-Id mancante.")

    user = getattr(request.state, "user", None)
    if user is None:
        raise HTTPException(status_code=401, detail="Utente non autenticato.")
    if not hasattr(user, "role"):
        raise HTTPException(status_code=500, detail="Profilo utente privo di ruolo.")
    if getattr(user, "id", None) != actor_id:
        raise HTTPException(status_code=422, detail="L'header X-Actor-Id non corrisponde all'utente autenticato.")
    return build_actor_context(user.id, user.role)


def permissions_bypass() -> bool:
    """Return whether permission checks should be bypassed."""

    raw_value = os.getenv("PERMISSIONS_BYPASS", "false")
    normalized = raw_value.strip().lower()
    return normalized in {"1", "true", "yes", "on"}
async def get_current_user(request: Request) -> ActorContext:
    """
    Provider FastAPI usato nei router:
    - se PERMISSIONS_BYPASS=true -> restituisce un ActorContext "di servizio" (CEO).
    - altrimenti richiede che request.state.user sia valorizzato (auth middleware).
    """
    if permissions_bypass():
        # Utente di servizio per ambienti di sviluppo/smoke-test
        return build_actor_context("svc-dev", "CEO")

    user = getattr(request.state, "user", None)
    if user is None:
        raise HTTPException(status_code=401, detail="Utente non autenticato.")
    if not hasattr(user, "role"):
        raise HTTPException(status_code=500, detail="Profilo utente privo di ruolo.")
    return build_actor_context(user.id, user.role)


def permissions_bypass() -> bool:
    """Return whether permission checks should be bypassed."""

    raw_value = os.getenv("PERMISSIONS_BYPASS", "false")
    normalized = raw_value.strip().lower()
    return normalized in {"1", "true", "yes", "on"}
