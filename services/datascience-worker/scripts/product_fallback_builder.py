# services/datascience-worker/scripts/product_fallback_builder.py
import re
import pandas as pd
import numpy as np
from typing import Dict

CATEGORIE = {
    'BOOSTER_NICOTINA': [
        r'booster\s*nicotina', r'booster\s*50/50', r'booster\s*80[/-]20',
        r'booster\s*cloud', r'booster\s*full\s*pg', r'booster\s*full\s*vg'
    ],
    'BASI_SENZA_NICOTINA': [
        r'base\s*(no|senza)\s*nic', r'base\s*fifty[- ]fifty', r'base\s*cloud\s*70/30'
    ],
    'AROMI_CONCENTRATI': [
        r'aroma', r'concentrat', r'mini\s*shot', r'mix\s*&\s*vape', r'shot10', r'shot\s*10'
    ],
    'LIQUIDI_PRONTI': [
        r'\b\d+\s*mg/ml\b', r'nic\.?\s*\d+', r'nicotina\s*\d+'
    ],
    'CONTENITORI': [
        r'boccett', r'flacone', r'box', r'apriflaconi', r'becher', r'pipett'
    ],
    'ACCESSORI': [
        r'catenin', r'cavett', r'adattator', r'magliett', r'shopping\s*bag'
    ],
    'MATERIE_PRIME': [
        r'\bpg\b', r'\bvg\b', r'\bh2o\b', r'acqua\s*depurat'
    ],
    'DISPOSITIVI': [
        r'puremax', r'\bg\s*class\b', r'\bsl\s*class\b', r'\bpx\s*pro\b', r'cartridge'
    ],
    'SERVIZI': [
        r'contributo', r'spese', r'coupon', r'acconto', r'ddt', r'proforma', r'imposta', r'ribaddebito'
    ]
}

def _first_match(text: str, patterns) -> bool:
    for pat in patterns:
        if re.search(pat, text, flags=re.IGNORECASE):
            return True
    return False

def _classifica(nome: str) -> Dict[str, str]:
    nome_l = (nome or "").lower()
    for cat, pats in CATEGORIE.items():
        if _first_match(nome_l, pats):
            return {"categoria": cat, "classe_prodotto": cat}
    return {"categoria": "ALTRO", "classe_prodotto": "ALTRO"}

def _norm_code(x: str) -> str:
    if x is None or pd.isna(x):
        return ""
    s = str(x).strip().upper()
    s = re.sub(r'\s+', '', s)
    return s

def _norm_name(x: str) -> str:
    if x is None or pd.isna(x) or str(x).strip() == "":
        return "Senza Nome"
    return str(x).strip()

def build_fallback_product_master(vendite_recenti: pd.DataFrame) -> pd.DataFrame:
    df = vendite_recenti.copy()
    if df.empty:
        return pd.DataFrame(columns=[
            "codice_norm","nome_prodotto","categoria","classe_prodotto",
            "prezzo_unitario","median_price","freq","prezzo_unitario_medio","fonte"
        ])

    if "codice_norm" not in df.columns:
        df["codice_norm"] = df.get("codice", "").apply(_norm_code)
    else:
        df["codice_norm"] = df["codice_norm"].apply(_norm_code)

    name_col = "nome" if "nome" in df.columns else None
    if name_col is None:
        for c in df.columns:
            if str(c).lower() in ["nome_prodotto","descrizione","product_name"]:
                name_col = c; break
    df["nome_prodotto"] = "Senza Nome" if name_col is None else df[name_col].apply(_norm_name)

    q = pd.to_numeric(df.get("quantita", 0), errors="coerce").fillna(0)
    imp = pd.to_numeric(df.get("imponibile", 0), errors="coerce").fillna(0.0)
    with np.errstate(divide='ignore', invalid='ignore'):
        unit_price = np.where(q > 0, imp / q, np.nan)
    df["_unit_price_recent"] = unit_price

    grp = df.groupby("codice_norm", dropna=False).agg(
        nome_prodotto=("nome_prodotto", "last"),
        median_price=("_unit_price_recent", lambda s: float(np.nanmedian(s)) if len(s) else np.nan),
        freq=("codice_norm", "size")
    ).reset_index()

    grp["prezzo_unitario_medio"] = grp["median_price"].round(2)
    grp["prezzo_unitario"] = np.nan

    cls = grp["nome_prodotto"].apply(_classifica).apply(pd.Series)
    out = pd.concat([grp.rename(columns={"codice_norm":"codice_norm"}), cls], axis=1)

    out["fonte"] = "fallback_from_sales_recent"
    out["median_price"] = out["median_price"].round(2)
    out["prezzo_unitario_medio"] = out["prezzo_unitario_medio"].round(2)
    out["freq"] = out["freq"].astype(int)

    # Calcola date primo/ultimo acquisto  
    if "data" in df.columns and not df.empty:
        # Fix pandas - usa agg separato
        date_min = df.groupby("codice_norm")["data"].min().reset_index()
        date_max = df.groupby("codice_norm")["data"].max().reset_index()
        date_min.columns = ["codice_norm", "data_primo_acquisto"]
        date_max.columns = ["codice_norm", "data_ultimo_acquisto"]
        date_stats = date_min.merge(date_max, on="codice_norm")
        out = out.merge(date_stats, on="codice_norm", how="left")
    else:
        out["data_primo_acquisto"] = pd.NaT
        out["data_ultimo_acquisto"] = pd.NaT

    # Aggiungi colonna note vuota
    out["note"] = ""

    out = out[["codice_norm","nome_prodotto","categoria","classe_prodotto",
            "prezzo_unitario","median_price","freq","prezzo_unitario_medio",
            "data_primo_acquisto","data_ultimo_acquisto","note","fonte"]]

    return out.sort_values(["categoria","nome_prodotto"]).reset_index(drop=True)
