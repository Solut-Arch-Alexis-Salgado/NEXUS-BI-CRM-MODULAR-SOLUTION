"""Normalize pipeline state data prior to applying strict constraints."""

from __future__ import annotations

import asyncio
from collections import defaultdict
from datetime import datetime

from prisma import Prisma
from prisma.enums import AuditEventType, DataFixAction, PipelineType


async def main() -> None:
    prisma = Prisma()
    await prisma.connect()
    try:
        await ensure_single_pipeline_membership(prisma)
        await ensure_single_stage_per_pipeline(prisma)
    finally:
        await prisma.disconnect()


async def ensure_single_pipeline_membership(prisma: Prisma) -> None:
    """Keep a single pipeline state per contact, favouring PULL when available."""

    states = await prisma.pipelinestate.find_many(order={"updatedAt": "desc"})
    grouped: dict[str, list] = defaultdict(list)
    for state in states:
        grouped[state.contactId].append(state)

    for contact_id, entries in grouped.items():
        if len(entries) <= 1:
            continue

        preferred = next((entry for entry in entries if entry.pipelineType == PipelineType.PULL), None)
        if preferred is None:
            preferred = entries[0]

        duplicates = [entry for entry in entries if entry.id != preferred.id]
        for duplicate in duplicates:
            await prisma.pipelinestate.delete(where={"id": duplicate.id})
            await _log_fix(
                prisma,
                action=DataFixAction.REMOVE_DUPLICATE,
                contact_id=contact_id,
                details={
                    "removed_state": {
                        "id": duplicate.id,
                        "pipeline_type": duplicate.pipelineType.value,
                        "stage": duplicate.stageKey,
                        "updated_at": duplicate.updatedAt.isoformat() if duplicate.updatedAt else None,
                    },
                    "preserved_state": {
                        "id": preferred.id,
                        "pipeline_type": preferred.pipelineType.value,
                        "stage": preferred.stageKey,
                    },
                },
            )


async def ensure_single_stage_per_pipeline(prisma: Prisma) -> None:
    """Ensure there is only one stage per contact and pipeline type."""

    states = await prisma.pipelinestate.find_many(order={"updatedAt": "desc"})
    grouped: dict[tuple[str, PipelineType], list] = defaultdict(list)
    for state in states:
        grouped[(state.contactId, state.pipelineType)].append(state)

    for (contact_id, pipeline_type), entries in grouped.items():
        if len(entries) <= 1:
            continue

        keeper = entries[0]
        for duplicate in entries[1:]:
            await prisma.pipelinestate.delete(where={"id": duplicate.id})
            await _log_fix(
                prisma,
                action=DataFixAction.MERGE_STATE,
                contact_id=contact_id,
                details={
                    "pipeline_type": pipeline_type.value,
                    "kept_state_id": keeper.id,
                    "removed_state": {
                        "id": duplicate.id,
                        "stage": duplicate.stageKey,
                        "updated_at": duplicate.updatedAt.isoformat() if duplicate.updatedAt else None,
                    },
                },
            )


async def _log_fix(
    prisma: Prisma,
    *,
    action: DataFixAction,
    contact_id: str,
    details: dict,
) -> None:
    await prisma.datafixjournal.create(
        data={
            "action": action,
            "targetContactId": contact_id,
            "details": details,
        }
    )
    await prisma.auditlog.create(
        data={
            "eventType": AuditEventType.DATA_FIX,
            "payload": {
                "action": action.value,
                "contactId": contact_id,
                "details": details,
                "timestamp": datetime.utcnow().isoformat() + "Z",
            },
        }
    )


if __name__ == "__main__":  # pragma: no cover - script entry point
    asyncio.run(main())
