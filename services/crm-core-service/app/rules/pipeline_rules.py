"""Canonical pipeline transitions and motivation catalogs for CRM pipelines."""

from __future__ import annotations

from typing import Dict, List

PipelineTypeLiteral = str
StageKey = str

ALLOWED_TRANSITIONS: Dict[PipelineTypeLiteral, Dict[StageKey, List[StageKey]]] = {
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

ADVANCE_REASONS: Dict[StageKey, List[str]] = {
    "QUALIFICATI": ["Budget confermato", "Decision maker identificato"],
    "PROPOSTA": ["Proposta inviata", "Incontro programmato"],
    "WON": [
        "Proposta accettata",
        "Contratto firmato",
        "Vendita conclusa",
        "Upsell effettuato",
        "Crosssell realizzato",
    ],
    "LOST": [
        "Prezzo troppo alto",
        "Concorrenza più forte",
        "Bisogno non prioritario",
        "Timing non appropriato",
    ],
}

ARCHIVE_REASONS: Dict[StageKey, List[str]] = {
    "NUOVI_LEAD": [
        "Non è interessato",
        "Budget insufficiente",
        "Timing non appropriato",
        "Prodotto non compatibile",
    ],
    "NEGOZIAZIONE": [
        "Prezzo non accettato",
        "Tempi di consegna",
        "Ha scelto un competitor",
        "Condizioni contrattuali",
        "Priorità cambiate",
        "Non interessato",
    ],
}

CLIENT_TYPES: List[str] = ["Tabaccheria", "Negoziante", "Distributore", "Corporate"]
