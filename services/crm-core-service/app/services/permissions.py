"""Role and permission helpers for pipeline workflows."""

from __future__ import annotations

"""Role and permission helpers for pipeline workflows."""

from __future__ import annotations

from dataclasses import dataclass, asdict
from typing import Dict

_CANONICAL_ROLE = {
    "ADMIN": "CEO",
    "CEO": "CEO",
    "OWNER": "OWNER",
    "BACKOFFICE": "BACKOFFICE",
    "SUPERVISORE": "SUPERVISORE",
    "SUPERVISOR": "SUPERVISORE",
    "AGENTE": "AGENTE",
    "AGENT": "AGENTE",
}


@dataclass(frozen=True)
class PermissionMatrix:
    """Represents the boolean capability flags available to an actor."""

    promote: bool
    transition: bool
    archive_immediate: bool
    archive_request: bool
    approve_archive: bool
    reject_archive: bool

    def to_dict(self) -> Dict[str, bool]:
        return asdict(self)


@dataclass(frozen=True)
class ActorContext:
    """Information about the currently authenticated actor."""

    id: str
    role: str
    original_role: str
    permissions: PermissionMatrix


def normalize_role(role: str) -> str:
    """Return the canonical role name for internal permission mapping."""

    return _CANONICAL_ROLE.get(role.upper(), "AGENTE") if role else "AGENTE"


def permission_matrix_for_role(role: str) -> PermissionMatrix:
    """Build the permission matrix for a canonical role."""

    canonical = normalize_role(role)

    if canonical in {"CEO", "OWNER"}:
        return PermissionMatrix(
            promote=True,
            transition=True,
            archive_immediate=True,
            archive_request=True,
            approve_archive=True,
            reject_archive=True,
        )
    if canonical == "BACKOFFICE":
        return PermissionMatrix(
            promote=True,
            transition=True,
            archive_immediate=False,
            archive_request=True,
            approve_archive=False,
            reject_archive=False,
        )
    # Supervisors and agents can only transition stages
    return PermissionMatrix(
        promote=False,
        transition=True,
        archive_immediate=False,
        archive_request=False,
        approve_archive=False,
        reject_archive=False,
    )


def build_actor_context(user_id: str, role: str) -> ActorContext:
    """Create an ActorContext from persisted user information."""

    canonical_role = normalize_role(role)
    matrix = permission_matrix_for_role(canonical_role)
    return ActorContext(id=user_id, role=canonical_role, original_role=role, permissions=matrix)
