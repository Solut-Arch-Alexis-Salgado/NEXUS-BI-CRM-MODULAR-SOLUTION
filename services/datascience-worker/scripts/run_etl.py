# services/datascience-worker/scripts/run_etl.py 
# (Versione 12.0 - Definitiva) Integra: MDM Clienti, Gestione Prodotti, Parsing Contatti, Feature Engineering

import os
import pandas as pd
import logging
import re
import uuid
from thefuzz import process, fuzz

# --- Configurazione ---
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
DATA_PATH_INTERNAL = "/app/data_sources"
EXPORT_PATH_INTERNAL = "/app/data_exports"

SOURCE_FILES = {
    "raw_sales": {"path": os.path.join(DATA_PATH_INTERNAL, "01_raw_sales_export.csv"), "key_col": "cliente"},
    "master_anagraphics": {"path": os.path.join(DATA_PATH_INTERNAL, "04_master_client_anagraphics.csv"), "key_col": "cliente"},
    "products": {"path": os.path.join(DATA_PATH_INTERNAL, "Aechitettura_Prodotti_TSvapo_2024.csv")}
}

# --- Funzioni di Utility e di Estrazione (Robuste e Finali) ---
def robust_csv_reader(path, dtype_map=None):
    try:
        df_temp = pd.read_csv(path, header=None, sep=None, engine='python', encoding='utf-8-sig', dtype=str, encoding_errors='ignore')
        header_row_index = -1
        for i, row in df_temp.head(10).iterrows():
            row_str = ','.join(row.astype(str).str.lower())
            if 'data' in row_str or 'cliente' in row_str or 'nome_prodotto' in row_str: header_row_index = i; break
        df = pd.read_csv(path, header=header_row_index if header_row_index != -1 else 0, sep=None, engine='python', encoding='utf-8-sig', dtype=dtype_map or str)
        return df
    except Exception as e:
        logging.error(f"❌ ERRORE CRITICO durante la lettura di '{os.path.basename(path)}': {e}"); return None

def clean_column_names(df):
    cols = df.columns
    new_cols = []
    for col in cols:
        if not isinstance(col, str): col = str(col)
        new_col = col.lower().strip()
        new_col = re.sub(r'[^a-z0-9_]+', '_', new_col)
        new_col = new_col.strip('_')
        new_cols.append(new_col)
    df.columns = new_cols
    return df

# --- Logica di Processing Specifica ---

def parse_contact_info(input_string):
    """
    Algoritmo di parsing per separare nome contatto e azienda.
    """
    if not isinstance(input_string, str):
        return {'nome_contatto': '', 'azienda': ''}

    if '/' in input_string:
        parts = input_string.split('/')
        azienda = parts[0].strip()
        nome_contatto = parts[1].strip()
    else:
        business_keywords = ['srl', 'sas', 'di', 'da', 'sigarette', 'elettroniche', 'svap', 'shop', 'store']
        if any(keyword in input_string.lower() for keyword in business_keywords):
            azienda = input_string.strip()
            nome_contatto = ""
        else:
            azienda = ""
            nome_contatto = input_string.strip()
    return {'nome_contatto': nome_contatto, 'azienda': azienda}

def feature_engineering_dates(df, date_col='data'):
    """
    Crea feature temporali a partire da una colonna data.
    """
    if date_col not in df.columns:
        logging.warning(f"Colonna data '{date_col}' non trovata per il feature engineering."); return df

    df[date_col] = pd.to_datetime(df[date_col], errors='coerce', dayfirst=True)
    df['giorno_settimana'] = df[date_col].dt.dayofweek
    df['settimana_anno'] = df[date_col].dt.isocalendar().week
    df['mese'] = df[date_col].dt.month
    df['trimestre'] = df[date_col].dt.quarter
    df['giorno_mese'] = df[date_col].dt.day
    df['giorno_anno'] = df[date_col].dt.dayofyear
    # Calcolo settimana del mese
    df['settimana_mese'] = df[date_col].dt.day.apply(lambda d: (d-1)//7 + 1)
    return df

# --- Funzione Main Orchestrator ---
def main():
    logging.info("🚀 Avvio Pipeline ETL & MDM Definitiva.")

    # 1. Estrazione Dati
    df_sales = robust_csv_reader(SOURCE_FILES['raw_sales']['path'], dtype_map={'cap': str})
    df_master_anagraphics = robust_csv_reader(SOURCE_FILES['master_anagraphics']['path'], dtype_map={'cap': str})
    df_products = robust_csv_reader(SOURCE_FILES['products']['path'])

    if any(df is None for df in [df_sales, df_master_anagraphics, df_products]):
        logging.error("Errore nel caricamento dei file sorgente. Pipeline interrotta."); return

    # Pulizia nomi colonne
    df_sales = clean_column_names(df_sales)
    df_master_anagraphics = clean_column_names(df_master_anagraphics)
    df_products = clean_column_names(df_products)

    # 2. Processing Prodotti
    logging.info("Step 2: Processing Anagrafica Prodotti...")
    df_products.rename(columns={'codice_attualizzato': 'product_uuid'}, inplace=True)
    cols_to_drop_products = ['codice_prodotto', 'nuovo_codice']
    df_products_clean = df_products.drop(columns=[col for col in cols_to_drop_products if col in df_products.columns])

    # 3. Processing Clienti (MDM)
    logging.info("Step 3: Processing Anagrafica Clienti (MDM)...")
    # Applica il parsing per separare nome e azienda
    parsed_master = df_master_anagraphics['cliente'].apply(lambda x: pd.Series(parse_contact_info(x)))
    df_master_anagraphics = pd.concat([df_master_anagraphics, parsed_master], axis=1)

    # Creazione UUID e consolidamento
    df_master_anagraphics['customer_uuid'] = [str(uuid.uuid4()) for _ in range(len(df_master_anagraphics))]

    # 4. Creazione Tabella Vendite
    logging.info("Step 4: Creazione Tabella Vendite...")
    # Merge per ottenere customer_uuid (semplificato, usa il merge diretto per ora)
    df_sales_merged = pd.merge(df_sales, df_master_anagraphics[['cliente', 'customer_uuid']], on='cliente', how='left')
    # Merge per ottenere product_uuid
    df_sales_merged = pd.merge(df_sales_merged, df_products_clean[['nome_prodotto', 'product_uuid']], left_on='nome', right_on='nome_prodotto', how='left')

    # 5. Feature Engineering sulle Date
    logging.info("Step 5: Esecuzione Feature Engineering...")
    df_sales_final = feature_engineering_dates(df_sales_merged, date_col='data')

    # 6. Pulizia Colonne Finali
    logging.info("Step 6: Pulizia colonne non necessarie...")
    columns_to_drop = ['documento', 'serie', 'centro_ricavo', 'indirizzo_extra', 'valuta_orig', 'categoria_conto', 'u_m']
    df_sales_final = df_sales_final.drop(columns=[col for col in columns_to_drop if col in df_sales_final.columns], errors='ignore')
    df_master_anagraphics = df_master_anagraphics.drop(columns=[col for col in columns_to_drop if col in df_master_anagraphics.columns], errors='ignore')

    # 7. Riordino Colonne
    logging.info("Step 7: Riordino colonne per coerenza...")
    if 'customer_uuid' in df_master_anagraphics.columns:
        df_master_anagraphics = df_master_anagraphics[['customer_uuid'] + [col for col in df_master_anagraphics.columns if col != 'customer_uuid']]

    # 8. Load - Salvataggio dei file finali
    logging.info("Step 8: Salvataggio file di output...")
    df_master_anagraphics.to_csv(os.path.join(EXPORT_PATH_INTERNAL, "CLIENTI_MASTER.csv"), index=False)
    df_products_clean.to_csv(os.path.join(EXPORT_PATH_INTERNAL, "PRODOTTI_MASTER.csv"), index=False)
    df_sales_final.to_csv(os.path.join(EXPORT_PATH_INTERNAL, "VENDITE_ENRICHED.csv"), index=False)

    logging.info("🏁 Pipeline ETL & MDM terminata con successo.")

if __name__ == "__main__":
    main()