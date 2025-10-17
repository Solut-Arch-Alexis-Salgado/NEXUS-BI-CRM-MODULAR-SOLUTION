"""Stage configuration and transition rules for pipeline workflows."""

from __future__ import annotations

from typing import Dict

from ..models.pipeline_domain import PipelineTypeLiteral, UnifiedPipelineStage

# derived from docs/rules/pipeline_rules_map.ts – keep in sync with docs.
PIPELINE_RULES: Dict[PipelineTypeLiteral, Dict[str, list[str]]] = {
    "PUSH": {
        "NUOVI_LEAD": ["QUALIFICATI"],
        "QUALIFICATI": ["PROPOSTA"],
        "PROPOSTA": ["NEGOZIAZIONE", "WON", "LOST"],
        "NEGOZIAZIONE": ["WON", "LOST"],
        "WON": [],
        "LOST": [],
    },
    "PULL": {
        "IN_ATTESA": ["IN_LAVORAZIONE", "CHIUSO"],
        "IN_LAVORAZIONE": ["CHIUSO"],
        "CHIUSO": [],
    },
}

_PUSH_STAGE_LABELS: Dict[str, str] = {
    "NUOVI_LEAD": "Nuovi lead",
    "QUALIFICATI": "Qualificati",
    "PROPOSTA": "Proposta",
    "NEGOZIAZIONE": "Negoziazione",
    "WON": "Vinti",
    "LOST": "Persi",
}

_PULL_STAGE_LABELS: Dict[str, str] = {
    "IN_ATTESA": "In attesa",
    "IN_LAVORAZIONE": "In lavorazione",
    "CHIUSO": "Chiuso",
}

_STAGE_LABELS: Dict[PipelineTypeLiteral, Dict[str, str]] = {
    "PUSH": _PUSH_STAGE_LABELS,
    "PULL": _PULL_STAGE_LABELS,
}

# Aliases ensure backwards compatibility with legacy stage keys.
STAGE_ALIASES: Dict[str, str] = {
    "CONFERMA": "QUALIFICATI",
    "NUOVI": "NUOVI_LEAD",
    "ATTIVO": "WON",
    "PERSO": "LOST",
    "NUOVO_ORDINE": "IN_ATTESA",
    "EVASO": "CHIUSO",
    "NON_EVASO": "IN_LAVORAZIONE",
}


def _build_stage_config(
    pipeline_type: PipelineTypeLiteral,
    entries: Dict[str, str],
) -> Dict[str, UnifiedPipelineStage]:
    rules = PIPELINE_RULES[pipeline_type]
    return {
        identifier: UnifiedPipelineStage(
            id=identifier,
            name=entries[identifier],
            pipeline_type=pipeline_type,
            allowed_transitions=rules.get(identifier, []),
        )
        for identifier in entries
    }


_PUSH_STAGE_CONFIG = _build_stage_config("PUSH", _PUSH_STAGE_LABELS)
_PULL_STAGE_CONFIG = _build_stage_config("PULL", _PULL_STAGE_LABELS)

_STAGE_CONFIGS: Dict[PipelineTypeLiteral, Dict[str, UnifiedPipelineStage]] = {
    "PUSH": _PUSH_STAGE_CONFIG,
    "PULL": _PULL_STAGE_CONFIG,
}


def get_stage_config(pipeline_type: PipelineTypeLiteral) -> Dict[str, UnifiedPipelineStage]:
    """Return the stage configuration map for the given pipeline type."""

    return _STAGE_CONFIGS[pipeline_type]


def resolve_stage_alias(stage_key: str) -> str:
    """Resolve legacy aliases to their canonical representation."""

    return STAGE_ALIASES.get(stage_key, stage_key)
