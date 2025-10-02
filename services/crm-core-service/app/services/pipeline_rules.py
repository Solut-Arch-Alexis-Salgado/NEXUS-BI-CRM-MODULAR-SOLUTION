"""Stage configuration and transition rules for pipeline workflows."""

from __future__ import annotations

from typing import Dict

from ..models.pipeline_domain import PipelineTypeLiteral, UnifiedPipelineStage

_PUSH_STAGE_ENTRIES: list[tuple[str, str]] = [
    ("NUOVI", "Nuovi"),
    ("QUALIFICATI", "Qualificati"),
    ("PROPOSTA", "Proposta"),
    ("NEGOZIAZIONE", "Negoziazione"),
    ("CONFERMA", "Conferma"),
    ("ATTIVO", "Attivo"),
    ("PERSO", "Perso"),
]

_PULL_STAGE_ENTRIES: list[tuple[str, str]] = [
    ("NUOVO_ORDINE", "Nuovo ordine"),
    ("IN_LAVORAZIONE", "In lavorazione"),
    ("EVASO", "Evaso"),
    ("NON_EVASO", "Non evaso"),
]


def _build_stage_config(
    pipeline_type: PipelineTypeLiteral,
    entries: list[tuple[str, str]],
) -> Dict[str, UnifiedPipelineStage]:
    stage_ids = [identifier for identifier, _ in entries]
    transitions: Dict[str, list[str]] = {
        identifier: [candidate for candidate in stage_ids if candidate != identifier]
        for identifier in stage_ids
    }

    return {
        identifier: UnifiedPipelineStage(
            id=identifier,
            name=label,
            pipeline_type=pipeline_type,
            allowed_transitions=transitions[identifier],
        )
        for identifier, label in entries
    }


_PUSH_STAGE_CONFIG = _build_stage_config("PUSH", _PUSH_STAGE_ENTRIES)
_PULL_STAGE_CONFIG = _build_stage_config("PULL", _PULL_STAGE_ENTRIES)

_STAGE_CONFIGS: Dict[PipelineTypeLiteral, Dict[str, UnifiedPipelineStage]] = {
    "PUSH": _PUSH_STAGE_CONFIG,
    "PULL": _PULL_STAGE_CONFIG,
}


def get_stage_config(pipeline_type: PipelineTypeLiteral) -> Dict[str, UnifiedPipelineStage]:
    """Return the stage configuration map for the given pipeline type."""

    return _STAGE_CONFIGS[pipeline_type]
