# services/datascience-worker/scripts/run_etl.py
# Versione 3.0 - Implementazione completa del processo MDM a 7 fasi

import pandas as pd
import yaml
import uuid
from thefuzz import process, fuzz
import os
import logging
import re

# --- CONFIGURAZIONE ---
# Configura un logger dettagliato per tracciare ogni passaggio del processo
logging.basicConfig(
    level=logging.INFO, 
    format='%(asctime)s - [%(levelname)s] - %(message)s'
)

# Definisce i percorsi dei file per evitare hardcoding
PATHS = {
    "sources": "data_sources",
    "exports": "data_exports",
    "schema": "docs/data_schema.yml"
}

# --- FUNZIONI DI UTILITY ---

def find_header_row(file_path, max_scan_rows=10):
    """Identifica dinamicamente la riga dell'intestazione in un CSV."""
    with open(file_path, 'r', encoding='utf-8') as f:
        for i, line in enumerate(f):
            if 'cliente' in line.lower() or 'codice' in line.lower():
                logging.info(f"Intestazione trovata alla riga {i+1} per il file {os.path.basename(file_path)}")
                return i
            if i >= max_scan_rows:
                break
    logging.warning(f"Intestazione non trovata dinamicamente per {os.path.basename(file_path)}. Uso la riga 0.")
    return 0

def clean_currency(series):
    """Pulisce una colonna Pandas contenente valori di valuta in formato stringa."""
    if series.dtype == 'object':
        series = series.str.replace('EUR', '', regex=False).str.replace(',', '.', regex=False).str.strip()
    return pd.to_numeric(series, errors='coerce').fillna(0)

def normalize_text(series):
    """Normalizza una colonna testuale (es. Title Case)."""
    if series.dtype == 'object':
        return series.str.strip().str.title()
    return series

def get_schema(schema_path, key):
    """Carica lo schema (colonne, nomi file) da un file YAML."""
    try:
        with open(schema_path, 'r') as f:
            schema = yaml.safe_load(f)
        return schema[key]
    except Exception as e:
        logging.error(f"Errore nel caricamento dello schema da {schema_path} per la chiave {key}: {e}")
        return None

# --- CLASSE PRINCIPALE ETL ---

class NexusMDM:
    """
    Orchestra il processo di ETL e Master Data Management seguendo
    la specifica a 7 fasi definita per il progetto NEXUS-CRM.
    """
    def __init__(self, paths):
        self.paths = paths
        self.data = {}
        self.master_records = {}

    def run_pipeline(self):
        """Esegue l'intera pipeline di MDM in sequenza."""
        try:
            self.fase_1_ingest_standardize()
            self.fase_2_customer_mdm()
            self.fase_3_product_mdm()
            self.fase_4_back_propagation()
            self.fase_5_feature_engineering()
            self.fase_6_segregate_data()
            self.fase_7_apply_final_schema()
            logging.info("✅ Pipeline completata con successo!")
        except Exception as e:
            logging.error(f"❌ Esecuzione della pipeline fallita: {e}", exc_info=True)

    def fase_1_ingest_standardize(self):
        """FASE 1: Carica i dati grezzi, li pulisce e li standardizza."""
        logging.info("--- INIZIO FASE 1: Ingestione e Standardizzazione ---")
        
        # Carica tutti i file sorgente
        source_files = {
            "sales_raw": "01_raw_sales_export.csv",
            "segments": "02_crm_client_segments.csv",
            "sales_hist": "03_historical_sales.csv",
            "clients_master": "04_master_client_anagraphics.csv",
            "products_master": "05_master_product_catalog.csv"
        }
        for key, filename in source_files.items():
            path = os.path.join(self.paths["sources"], filename)
            header_row = find_header_row(path)
            self.data[key] = pd.read_csv(path, skiprows=header_row)
            logging.info(f"Caricato: {filename} ({len(self.data[key])} righe)")
        
        # Unifica le vendite attuali e storiche in un unico DataFrame
        self.data['sales_full'] = pd.concat([self.data['sales_raw'], self.data['sales_hist']], ignore_index=True)
        
        # Applica pulizia e normalizzazione
        logging.info("Applicazione pulizia e normalizzazione dei tipi di dato...")
        df = self.data['sales_full']
        df['cap'] = df['cap'].astype(str).str.zfill(5)
        df['imponibile'] = clean_currency(df['imponibile'])
        df['iva'] = clean_currency(df['iva'])
        df['quantita'] = pd.to_numeric(df['quantita'], errors='coerce').fillna(0)
        df['cliente'] = normalize_text(df['cliente'])
        df['data'] = pd.to_datetime(df['data'], errors='coerce')
        
        logging.info("--- FINE FASE 1 ---")

    def fase_2_customer_mdm(self):
        """FASE 2: Crea il Master Customer Record con UUID univoci."""
        logging.info("--- INIZIO FASE 2: Consolidamento Clienti (MDM) ---")
        
        # Estrae i clienti unici da tutte le fonti
        clients_sales = self.data['sales_full']['cliente'].unique()
        clients_master_anagraphics = self.data['clients_master']['cliente registrato'].unique()
        all_clients = pd.Series(list(set(clients_sales) | set(clients_master_anagraphics))).dropna()

        # Logica di Fuzzy Matching per consolidare i duplicati
        unique_clients_map = {}
        for client_name in all_clients:
            match = process.extractOne(client_name, unique_clients_map.keys(), scorer=fuzz.token_set_ratio, score_cutoff=90)
            if match:
                # Trovato un duplicato, assegna lo stesso UUID
                unique_clients_map[client_name] = unique_clients_map[match[0]]
            else:
                # Nuovo cliente unico, genera un nuovo UUID
                unique_clients_map[client_name] = f"cust_{uuid.uuid4()}"
        
        # Crea il DataFrame del Master Customer Record
        master_df = pd.DataFrame(unique_clients_map.items(), columns=['cliente', 'customer_uuid'])
        
        # Arricchimento: Calcolo prima/ultima data ordine
        sales_dates = self.data['sales_full'].groupby('cliente')['data'].agg(['min', 'max']).reset_index()
        sales_dates.rename(columns={'min': 'data_primo_ordine', 'max': 'data_ultimo_ordine'}, inplace=True)
        
        master_df = pd.merge(master_df, sales_dates, on='cliente', how='left')
        self.master_records['customers'] = master_df
        logging.info(f"Creato Master Customer Record con {len(master_df)} clienti unici.")
        logging.info("--- FINE FASE 2 ---")

    def fase_3_product_mdm(self):
        """FASE 3: Crea il Master Product Record, gestendo anche i nuovi prodotti."""
        logging.info("--- INIZIO FASE 3: Consolidamento Prodotti (MDM) ---")
        
        # Estrae i codici prodotto unici da tutte le vendite
        product_codes_sales = self.data['sales_full']['codice'].dropna().unique()
        
        # Crea una mappa per assegnare un product_uuid univoco a ogni codice
        product_uuid_map = {code: f"prod_{uuid.uuid4()}" for code in product_codes_sales}
        
        df_map = pd.DataFrame(product_uuid_map.items(), columns=['codice', 'product_uuid'])
        
        # Carica l'anagrafica prodotti esistente
        df_products_master = self.data['products_master']
        
        # Unisce la mappa UUID con l'anagrafica esistente
        # `how='left'` per mantenere TUTTI i prodotti delle vendite, anche quelli nuovi
        master_df = pd.merge(df_map, df_products_master, on='codice', how='left')
        
        # Logica per gestire il "Codice_Attualizzato" se esiste, altrimenti usa il nuovo UUID
        if 'Codice_Attualizzato' in master_df.columns:
            # Se esiste, il Codice_Attualizzato ha la priorità, ma solo se non è nullo
            master_df['product_uuid'] = master_df['Codice_Attualizzato'].fillna(master_df['product_uuid'])
        
        self.master_records['products'] = master_df
        logging.info(f"Creato Master Product Record con {len(master_df)} prodotti unici.")
        logging.info("--- FINE FASE 3 ---")

    def fase_4_back_propagation(self):
        """FASE 4: Propaga i `customer_uuid` e `product_uuid` sul dataset delle vendite."""
        logging.info("--- INIZIO FASE 4: Back-Propagation dei Dati Master ---")
        
        df_sales = self.data['sales_full']
        
        # Propagazione customer_uuid
        df_sales = pd.merge(df_sales, self.master_records['customers'][['cliente', 'customer_uuid']], on='cliente', how='left')
        
        # Propagazione product_uuid
        # Usiamo solo le colonne 'codice' e 'product_uuid' per evitare colonne duplicate
        df_sales = pd.merge(df_sales, self.master_records['products'][['codice', 'product_uuid']], on='codice', how='left')
        
        # Arricchimento con segmenti
        # Assumiamo che il file segments usi 'customer_uuid' come chiave
        if 'segments' in self.data:
            df_sales = pd.merge(df_sales, self.data['segments'], on='customer_uuid', how='left')
        
        self.data['sales_enriched'] = df_sales
        logging.info("Propagati UUID di clienti e prodotti sul dataset di vendita.")
        logging.info("--- FINE FASE 4 ---")

    def fase_5_feature_engineering(self):
        """FASE 5: Crea nuove feature temporali."""
        logging.info("--- INIZIO FASE 5: Feature Engineering ---")
        
        df = self.data['sales_enriched']
        df['anno'] = df['data'].dt.year
        df['mese'] = df['data'].dt.month
        df['settimana'] = df['data'].dt.isocalendar().week
        df['giorno_settimana'] = df['data'].dt.day_name()
        
        self.data['sales_final'] = df
        logging.info("Create nuove feature temporali (anno, mese, settimana...).")
        logging.info("--- FINE FASE 5 ---")

    def fase_6_segregate_data(self):
        """FASE 6: Separa i dati di vendita da costi e imposte."""
        logging.info("--- INIZIO FASE 6: Segregazione dei Dati ---")
        
        df = self.data['sales_final']
        
        # Logica di segregazione: si assume che i costi abbiano imponibile <= 0 o codici specifici.
        # Questa è una regola semplificata da affinare in base al business.
        is_cost = (df['imponibile'] <= 0) | (df['codice'].str.contains('COSTO|IMPOSTA', na=False, flags=re.IGNORECASE))
        
        self.data['df_vendite_nette'] = df[~is_cost]
        self.data['df_costi_imposte'] = df[is_cost]
        
        logging.info(f"Segregazione completata: {len(self.data['df_vendite_nette'])} righe di vendita, {len(self.data['df_costi_imposte'])} righe di costo.")
        logging.info("--- FINE FASE 6 ---")

    def fase_7_apply_final_schema(self):
        """FASE 7: Applica lo schema finale e salva gli output CSV."""
        logging.info("--- INIZIO FASE 7: Applicazione Schema e Salvataggio ---")
        os.makedirs(self.paths["exports"], exist_ok=True)
        
        # Mappa dei DataFrame finali e delle loro chiavi nello schema
        outputs = {
            "golden_record": self.data['df_vendite_nette'],
            "cost_archive": self.data['df_costi_imposte'],
            "master_customer_anagraphics": self.master_records['customers']
        }
        
        for schema_key, df in outputs.items():
            schema_info = get_schema(self.paths["schema"], schema_key)
            if not schema_info:
                logging.warning(f"Salto output per '{schema_key}' - schema non trovato.")
                continue
            
            file_name = schema_info.get("file_name", f"{schema_key}.csv")
            final_columns = [col['name'] for col in schema_info.get("columns", [])]
            
            # Seleziona solo le colonne presenti sia nel DF che nello schema
            available_columns = [col for col in final_columns if col in df.columns]
            df_to_save = df[available_columns]
            
            output_path = os.path.join(self.paths["exports"], file_name)
            df_to_save.to_csv(output_path, index=False)
            logging.info(f"SALVATO: '{file_name}' con {len(available_columns)} colonne in '{self.paths['exports']}'.")
            
        logging.info("--- FINE FASE 7 ---")


def main():
    """Punto di ingresso per l'esecuzione del processo ETL/MDM."""
    logging.info("Avvio del processo NEXUS-CRM ETL & MDM...")
    
    mdm_processor = NexusMDM(PATHS)
    mdm_processor.run_pipeline()

if __name__ == "__main__":
    main()
    