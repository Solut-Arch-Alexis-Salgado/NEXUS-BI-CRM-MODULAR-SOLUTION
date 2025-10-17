"""Minimal FastAPI application for CRM core service tests."""

from fastapi import Depends, FastAPI

from .dependencies import get_current_user
from .routers.contact_membership import router as contact_membership_router
from .routers.contacts_archive import router as contacts_archive_router
from .routers.permissions import router as permissions_router
from .routers.pipeline_api import router as pipeline_router
from .routers.pipeline_rules import router as pipeline_rules_router

app = FastAPI(title="Nexus CRM Core API (Test)")

app.include_router(pipeline_router, dependencies=[Depends(get_current_user)])
app.include_router(pipeline_rules_router, dependencies=[Depends(get_current_user)])
app.include_router(contact_membership_router, dependencies=[Depends(get_current_user)])
app.include_router(contacts_archive_router, dependencies=[Depends(get_current_user)])
app.include_router(permissions_router, dependencies=[Depends(get_current_user)])

# Prisma client is injected during tests via app.state.prisma
app.state.prisma = None
