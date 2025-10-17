"""Business rules and constants for CRM pipeline workflows."""

from .pipeline_rules import (
    ADVANCE_REASONS,
    ALLOWED_TRANSITIONS,
    ARCHIVE_REASONS,
    CLIENT_TYPES,
)

__all__ = [
    "ALLOWED_TRANSITIONS",
    "ADVANCE_REASONS",
    "ARCHIVE_REASONS",
    "CLIENT_TYPES",
]
