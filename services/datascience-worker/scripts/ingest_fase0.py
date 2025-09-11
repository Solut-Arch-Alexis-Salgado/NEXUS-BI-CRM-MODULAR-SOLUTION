# services/datascience-worker/scripts/ingest_fase0.py
# Fase 0: Ingest hardening + normalizzazioni base per export FattureInCloud

from __future__ import annotations
import io
import re
import pandas as pd
import numpy as np

# Pattern e mapping
MUST_HAVE = ("Data", "Documento", "Cliente", "Codice", "Nome")
SERVICE_PATTERNS = [
    r"^\s*ottenuto da", r"^\s*generato il", r"^\s*esportato il",
    r"^\s*report del", r"^\s*$"
]
RE_MONEY = re.compile(r"[^0-9,.\-]")
RE_CAP5 = re.compile(r"(\d{5})")
RE_CODE = re.compile(r"[^A-Z0-9_\-\.]")

RENAME_SALES = {
    "Data": "data", "Documento": "documento", "Numero": "numero", "Cliente": "cliente",
    "Indirizzo cliente": "indirizzo", "Comune": "citta", "Provincia": "provincia", "CAP": "cap",
    "Codice": "codice", "Nome": "nome", "Quantita": "quantita", "Imponibile": "imponibile", "IVA": "iva"
}

def _read_text(path: str) -> str:
    for enc in ("utf-8-sig", "latin-1", "cp1252"):
        try:
            with open(path, "r", encoding=enc, errors="ignore") as f:
                return f.read()
        except Exception:
            pass
    with open(path, "r", encoding="utf-8", errors="ignore") as f:
        return f.read()

def _detect_sep(line0: str) -> str:
    counts = {";": line0.count(";"), ",": line0.count(","), "\t": line0.count("\t")}
    return max(counts, key=counts.get) or ";"

def _detect_header(lines: list[str]) -> int:
    for i, ln in enumerate(lines[:80]):
        low = ln.strip().lower()
        if any(re.match(p, low) for p in SERVICE_PATTERNS):
            continue
        if all(tok.lower() in low for tok in [t.lower() for t in MUST_HAVE]):
            return i
    return 0

def _clean_money_ser(s: pd.Series) -> pd.Series:
    s = s.astype(str).str.replace(RE_MONEY, "", regex=True)
    s = s.str.replace(".", "", regex=False).str.replace(",", ".", regex=False)
    return pd.to_numeric(s, errors="coerce").round(2)

def _norm_text(v) -> str:
    if pd.isna(v): return ""
    return str(v).strip().upper()

def _norm_code(v) -> str:
    if pd.isna(v): return ""
    return RE_CODE.sub("", str(v).strip().upper())

def _norm_cap(v):
    if pd.isna(v): return pd.NA
    m = RE_CAP5.search(str(v))
    return m.group(1) if m else pd.NA

def _read_sales_common(path: str) -> pd.DataFrame:
    raw = _read_text(path)
    lines = raw.splitlines()
    if not lines:
        return pd.DataFrame()

    sep = _detect_sep(lines[0])
    hdr = _detect_header(lines)

    df = pd.read_csv(io.StringIO(raw), sep=sep, header=hdr, engine="python", dtype=str, na_values=["", "NA", "N/A", "NaN"])

    # se l'header è finito come riga dati, toglilo
    if "Data" in df.columns:
        df = df[df["Data"].str.upper() != "DATA"]

    # rinomina verso canonico (solo se presenti)
    to_rename = {k: v for k, v in RENAME_SALES.items() if k in df.columns}
    if to_rename:
        df = df.rename(columns=to_rename)

    # numeriche
    if "quantita" in df.columns:
        df["quantita"] = pd.to_numeric(df["quantita"], errors="coerce")
    for col in ("imponibile", "iva"):
        if col in df.columns:
            df[col] = _clean_money_ser(df[col])

    # cap
    if "cap" in df.columns:
        df["cap"] = df["cap"].apply(_norm_cap)

    # colonne norm garantite
    df["cliente_norm"] = df.get("cliente", pd.Series([pd.NA] * len(df))).apply(_norm_text)
    df["codice_norm"]  = df.get("codice",  pd.Series([pd.NA] * len(df))).apply(_norm_code)
    df["cap_norm"]     = df.get("cap",     pd.Series([pd.NA] * len(df))).apply(
        lambda x: x if pd.isna(x) else str(x).zfill(5)
    )

    # date + derivate
    if "data" in df.columns:
        # Standardizza formato date - conversione intelligente
        df["data"] = df["data"].astype(str)
        # Converte dd/mm/yyyy -> yyyy-mm-dd (solo se match esatto)
        df["data"] = df["data"].str.replace(r"^(\d{1,2})/(\d{1,2})/(\d{4})$", r"\3-\2-\1", regex=True)
        dt = pd.to_datetime(df["data"], errors="coerce")
        df["data"] = dt.dt.strftime("%Y-%m-%d")
        df["anno"] = dt.dt.year
        df["mese"] = dt.dt.month
        df["trimestre"] = ((dt.dt.month - 1) // 3 + 1)
        df["semestre"] = ((dt.dt.month - 1) // 6 + 1)
        df["settimana_anno"] = dt.dt.isocalendar().week.astype("Int64")
        df["settimana_mese"] = (((dt.dt.day - 1) // 7) + 1)
        df["giorno_anno"] = dt.dt.dayofyear

        # rimuovi tutte le 'unnamed_*'
        df = df.loc[:, ~df.columns.str.lower().str.startswith("unnamed")]
        return df

def load_sales_recent(path: str) -> pd.DataFrame:
    """Legge 01_raw_sales_export.csv con hardening + normalizzazioni."""
    df = _read_sales_common(path)
    if len(df):
        df["periodo_dato"] = "Originale"
    return df

def load_sales_historical(path: str) -> pd.DataFrame:
    """Legge 03_historical_sales.csv con hardening; tracciabilità per RF-016."""
    df = _read_sales_common(path)
    if len(df):
        df["periodo_dato"] = "Imputato"
        if "_imponibile_calcolato" not in df.columns:
            df["_imponibile_calcolato"] = pd.Series([pd.NA] * len(df), dtype="boolean")
        if "_prezzo_unitario_medio_utilizzato" not in df.columns:
            df["_prezzo_unitario_medio_utilizzato"] = pd.Series([np.nan] * len(df), dtype="float")
    return df
