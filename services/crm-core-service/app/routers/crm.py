"""Placeholder CRM router delegating to the stub implementation."""

from __future__ import annotations

from fastapi import APIRouter

from . import stub_crm

router = APIRouter()
router.include_router(stub_crm.router)
