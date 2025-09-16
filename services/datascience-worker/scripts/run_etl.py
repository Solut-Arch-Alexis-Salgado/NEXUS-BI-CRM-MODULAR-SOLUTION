# services/datascience-worker/scripts/run_etl.py
# VERSIONE 4.0 - Allineata al PRD con ottimizzazioni

import pandas as pd
import yaml
import uuid
import os
import logging
import re
from typing import Dict, List, Optional, Callable
import gc
from datetime import datetime
import time 
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from ingest_fase0 import load_sales_recent, load_sales_historical
from product_fallback_builder import build_fallback_product_master

logger = logging.getLogger(__name__)

class ProgressLogger:
    """Logger per tracciare progresso e performance"""
    
    def __init__(self):
        self.start_time = time.time()
        self.last_log_time = self.start_time
        self.processed_rows = 0
        
    def log_progress(self, current: int, total: int, stage: str):
        current_time = time.time()
        elapsed = current_time - self.last_log_time
        total_elapsed = current_time - self.start_time
        
        if elapsed > 30:  # Log ogni 30 secondi
            percent = (current / total) * 100
            rows_per_sec = (current - self.processed_rows) / elapsed if elapsed > 0 else 0
            
            logging.info(
                f"📊 {stage}: {current}/{total} ({percent:.1f}%) | "
                f"Velocità: {rows_per_sec:.1f} righe/sec | "
                f"Tempo totale: {total_elapsed:.1f}s"
            )
            
            self.last_log_time = current_time
            self.processed_rows = current


# Configurazione logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - [%(levelname)s] - %(message)s',
    handlers=[
        logging.FileHandler('etl_pipeline.log'),
        logging.StreamHandler()
    ]
)

# Configurazione percorsi
# Import enterprise configuration
from config import config

# Use dynamic configuration
PATHS = config.paths

# ====== COLUMN MAPPINGS PER SORGENTE (alias -> canonico) ======
COLUMN_MAP = {
    "sales_raw": {
        "cliente": "cliente", "cliente_registrato": "cliente",
        "cap": "cap", "cap.": "cap", "CAP": "cap",
        "indirizzo cliente": "indirizzo", "indirizzo Cliente": "indirizzo",
        "comune": "citta", "città": "citta",
        "provincia": "provincia",
        "data": "data",
        "codice": "codice", "codice prodotto": "codice", "codice_prodotto": "codice",
        "codice attualizzato": "codice_attualizzato", "codice_attualizzato": "codice_attualizzato",
        "nome": "nome",
        "quantità": "quantita", "quantita": "quantita",
        "imponibile": "imponibile", "totale (imponibile)": "imponibile",
        "iva": "iva"
    },
    "sales_hist": {
        "cliente": "cliente", "cliente_registrato": "cliente",
        "cap": "cap", "CAP": "cap",
        "indirizzo cliente": "indirizzo",
        "comune": "citta", "città": "citta",
        "provincia": "provincia",
        "data": "data",
        "codice": "codice", "codice prodotto": "codice", "codice_prodotto": "codice",
        "nome": "nome",
        "quantità": "quantita", "quantita": "quantita", "q.tà": "quantita", "qtà": "quantita"
    },
    "clients_master": {
        "cliente": "cliente",
        "id_contatto": "id_contatto", "id_contatto.": "id_contatto", "id_contatto ": "id_contatto",
        "indirizzo cliente": "indirizzo", "indirizzo": "indirizzo",
        "comune": "citta",
        "cap": "cap", "CAP": "cap",
        "sigla": "provincia_sigla", "provincia": "provincia_nome",
        "regione": "regione",
        "e-mail": "email", "email": "email",
        "telefono": "telefono",
        "negozio on-line": "negozio_online", "negozio_online": "negozio_online",
        "cluster_m": "cluster_m", "Cluster_M": "cluster_m",
        "nome_mercato": "nome_mercato", "Nome_Mercato": "nome_mercato",
        "cluster_g": "cluster_g", "Cluster_G": "cluster_g",
        "nome_geoagrafico": "nome_geoagrafico", "nome_geografico": "nome_geoagrafico",
        "latitudine": "latitudine", "longitudine": "longitudine",
        "superficie_kmq": "superficie_kmq", "superficie kmq": "superficie_kmq"
    },
    "products_master": {
        "codice": "codice", "codice_prodotto": "codice", "codice prodotto": "codice",
        "nuovo codice": "codice_attualizzato", "codice attualizzato": "codice_attualizzato", "codice_attualizzato": "codice_attualizzato",
        "nome": "nome_prodotto", "nome prodotto": "nome_prodotto", "nome_prodotto": "nome_prodotto",
        "categoria": "categoria",
        "classe prodotto": "classe_prodotto", "classe_prodotto": "classe_prodotto",
        "specificazione": "specificazione", "tipo_spec": "specificazione",
        "prezzo unitario": "prezzo_unitario", "prezzo_unitario_calc": "prezzo_unitario",
        "note adizionali": "note_adizionali", "note aggiuntive": "note_adizionali"
    },
    "segments": {
        "id_contatto": "id_contatto", "ID_Contatto": "id_contatto",
        "cliente": "cliente",
        "abc_xyz_classif": "abc_xyz_class", "ABC_XYZ_Classif": "abc_xyz_class",
        "rfm_segmentation": "rfm_class",
        "classe_crescita": "crescita", "crescita": "crescita",
        "clv": "clv",
        "clv_classe": "clv_class", "CLV_Classe": "clv_class",
        "segmento": "segmento",
        "driver_influenza_pca": "driver_influenza_pca", "Driver_Influenza_PCA": "driver_influenza_pca",
        "influenza_comportamentale_pca": "influenza_comportamentale_pca", "Influenza_Comportamentale_PCA": "influenza_comportamentale_pca",
        "product_similarity_segm": "product_similarity_segm",
        "client_similarity_segm": "client_similarity_segm",
        "dbscan_7clusters": "cluster", "DBSCAN_7Clusters": "cluster",
        "tipo_cliente": "tipo_cliente", "Tipo_Cliente": "tipo_cliente",
        "email_comunicazione": "email_comunicazione", "Email_Comunicazione": "email_comunicazione",
        "azioni_agenti": "azioni_agenti", "Azioni_Agenti": "azioni_agenti"
    }
}

CANONICAL_MIN = {
    "sales_raw": ["cliente","cap","indirizzo","citta","provincia","data","codice","nome","quantita","imponibile","iva"],
    "sales_hist": ["cliente","cap","indirizzo","citta","provincia","data","codice","nome","quantita"],
    "clients_master": ["cliente","id_contatto","indirizzo","citta","cap","provincia","regione","email","telefono","negozio_online",
                       "cluster_m","nome_mercato","cluster_g","nome_geoagrafico","latitudine","longitudine","superficie_kmq"],
    "products_master": ["codice","codice_attualizzato","nome_prodotto","categoria","classe_prodotto","specificazione","prezzo_unitario","note_adizionali"],
    "segments": ["id_contatto","cliente","abc_xyz_class","rfm_class","crescita","clv","clv_class","segmento","driver_influenza_pca",
                 "influenza_comportamentale_pca","product_similarity_segm","client_similarity_segm","cluster","tipo_cliente",
                 "email_comunicazione","azioni_agenti"]
}

def _standardize_headers(df: pd.DataFrame) -> pd.DataFrame:
    df = df.copy()
    
    # Rimuovi spazi extra e caratteri speciali
    df.columns = (
        df.columns
        .astype(str)
        .str.strip()
        .str.replace(r"\s+", "_", regex=True)  # Sostituisci spazi con underscore
        .str.replace(r"[^\w_]", "", regex=True)  # Rimuovi caratteri speciali
        .str.lower()
    )
    
    # Gestisci casi particolari comuni
    column_mappings = {
        'cap': 'cap',
        'cap_': 'cap',
        'cap__': 'cap',
        'città': 'citta',
        'citta_': 'citta',
        'quantità': 'quantita',
        'quantita_': 'quantita',
        'e_mail': 'email',
        'email_': 'email'
    }
    
    df = df.rename(columns=column_mappings)
    
    return df

def apply_column_mapping(file_key: str, df: pd.DataFrame) -> pd.DataFrame:
    """
    Applica mapping alias->canonico per un dato sorgente.
    Logga: originali, mappati, mancanti.
    """
    df = _standardize_headers(df)
    mapping = COLUMN_MAP.get(file_key, {})
    # rinomina alias
    df = df.rename(columns={src: dst for src, dst in mapping.items() if src in df.columns})
    # bridge specifico richiesto per coerenza fuzz: cliente_registrato -> cliente (se manca)
    if "cliente" not in df.columns and "cliente_registrato" in df.columns:
        df["cliente"] = df["cliente_registrato"]

    # diagnostica
    have = set(df.columns)
    need = set(CANONICAL_MIN.get(file_key, []))
    missing = sorted(list(need - have))
    logging.info(f"[INGEST:{file_key}] Colonne dopo mapping: {sorted(have)}")
    if missing:
        logging.warning(f"[INGEST:{file_key}] Mancano colonne canoniche: {missing}")
        # crea colonne vuote per le mancanti (evita rotture a valle)
        for col in missing:
            df[col] = pd.NA
    return df

def fuzzy_price(df_prod):
    """Riempie median_price mancanti; se non riesce usa fallback gerarchico."""
    df_prod = df_prod.copy()
    mask = df_prod['median_price'].isna()
    if mask.sum() == 0:
        return df_prod

    # --- 1) prepara testo di match -----------------
    df_prod['txt'] = (df_prod['categoria'].fillna('') + ' ' +
                      df_prod['classe_prodotto'].fillna('') + ' ' +
                      df_prod['nome_prodotto'].fillna(''))
    df_prod['txt'] = df_prod['txt'].str.strip()
    # se il testo è vuoto metti almeno il codice
    df_prod.loc[df_prod['txt'] == '', 'txt'] = df_prod['codice_norm']

    to_fill = df_prod[mask].copy()
    ref     = df_prod[~df_prod['median_price'].isna()].copy()

    # --- 2) se non ho punti di riferimento -> fallback medio per cat+classe --
    if ref.empty:
        df_prod.loc[mask, 'median_price'] = (
            df_prod.groupby(['categoria', 'classe_prodotto'])['median_price']
                   .transform('median')
        )
        df_prod.drop(columns='txt', inplace=True)
        return df_prod

    # --- 3) fuzzy solo se ho testo non vuoto -------------------------------
    ref_text  = ref['txt'].tolist()
    fill_text = to_fill['txt'].tolist()

    try:
        vect = TfidfVectorizer(analyzer='char_wb', ngram_range=(2,4))
        vect.fit(ref_text)
        ref_vec  = vect.transform(ref_text)
        fill_vec = vect.transform(fill_text)
        sim = cosine_similarity(fill_vec, ref_vec)      # shape (n_fill, n_ref)
        best_idx = sim.argmax(axis=1)
        best_sim = sim.max(axis=1)
        # prendi il prezzo del migliore solo se qualità alta
        df_prod.loc[mask, 'median_price'] = np.where(
            best_sim > 0.75,
            ref.iloc[best_idx]['median_price'].values,
            ref['median_price'].median()               # fallback globale
        )
    except ValueError:                                  # vocabulary vuoto
        # fallback: mediana per categoria+classe
        df_prod.loc[mask, 'median_price'] = (
            df_prod.groupby(['categoria', 'classe_prodotto'])['median_price']
                   .transform('median')
        )

    df_prod.drop(columns='txt', inplace=True)
    return df_prod

# Namespace UUID deterministico
NEXUS_NAMESPACE = uuid.uuid5(uuid.NAMESPACE_DNS, "nexus-crm-tsvapo")

class NexusETL:
    def __init__(self, paths: Dict[str, str]):
        self.paths = paths
        self.data: Dict[str, pd.DataFrame] = {}
        self.master_records: Dict[str, pd.DataFrame] = {}
        self.state: Dict = self._load_state()
        
    def _load_state(self) -> Dict:
        """Carica lo stato dell'ultima esecuzione"""
        try:
            if os.path.exists(self.paths["state"]):
                with open(self.paths["state"], 'r') as f:
                    return pd.read_json(f).to_dict()
        except:
            pass
        return {"last_processed_ts": {}}
    
    def _save_state(self):
        """Salva lo stato corrente"""
        try:
            state_df = pd.DataFrame([self.state])
            state_df.to_json(self.paths["state"], indent=2)
        except Exception as e:
            logging.warning(f"Errore nel salvataggio stato: {e}")

    def run_pipeline(self):
        """Esegue la pipeline ETL in sequenza"""
        try:
            logging.info("🚀 Avvio Pipeline ETL NEXUS-CRM")
            
            self.fase_1_ingestione()
            self.fase_2_mdm_clienti()
            self.fase_3_mdm_prodotti() 
            self.fase_4_arricchimento()
            self.fase_5_ricostruzione_storico()
            self.fase_6_creazione_dataset()
            self.fase_7_export()
            
            logging.info("✅ Pipeline completata con successo!")
            self._save_state()
            
        except Exception as e:
            logging.error(f"❌ Pipeline fallita: {e}", exc_info=True)
            raise


    def _optimize_dataframe_memory(self, df: pd.DataFrame) -> pd.DataFrame:
        """Ottimizza l'uso della memoria del DataFrame"""
        df = df.copy()
        
        # Converti le colonne stringa in categoria quando possibile
        for col in df.columns:
            if df[col].dtype == 'object':
                if df[col].nunique() / len(df) < 0.5:  # Se valori unici < 50%
                    df[col] = df[col].astype('category')
            
            # Ottimizza numerici
            elif 'int' in str(df[col].dtype):
                df[col] = pd.to_numeric(df[col], downcast='integer')
            elif 'float' in str(df[col].dtype):
                df[col] = pd.to_numeric(df[col], downcast='float')
        
        return df

    def _process_in_chunks(self, large_df: pd.DataFrame, process_func: Callable, chunk_size: int = 10000) -> pd.DataFrame:
        """Processa un DataFrame grande in chunk per evitare memory overflow"""
        chunks = []
        total_rows = len(large_df)
        
        for i in range(0, total_rows, chunk_size):
            chunk = large_df.iloc[i:i + chunk_size].copy()
            processed_chunk = process_func(chunk)
            chunks.append(processed_chunk)
            
            # Libera memoria
            del chunk
            gc.collect()
            
            if i % (chunk_size * 10) == 0:  # Log ogni 10 chunk
                logging.info(f"🔄 Processati {min(i + chunk_size, total_rows)}/{total_rows} righe")
        
        return pd.concat(chunks, ignore_index=True)
    
    def _smart_csv_reader(self, file_path: str) -> pd.DataFrame:
        """Legge CSV con header spurii, separatori vari, encoding diversi."""
        import chardet, io
        # -- rilevamento encoding --
        with open(file_path, 'rb') as f:
            enc = chardet.detect(f.read(100000))['encoding'] or 'utf-8-sig'

        # -- prova a leggere e trova l’header --
        with open(file_path, 'r', encoding=enc) as f:
            lines = [l for l in f]

        # cerca la prima riga che sembra un header (≥5 campi testuali)
        header_row = 0
        for i, line in enumerate(lines):
            if len(line.split(',')) >= 5 or len(line.split(';')) >= 5 or len(line.split('\t')) >= 5:
                # controlla che non sia solo numeri
                if re.search(r'[a-zA-Z]', line):
                    header_row = i
                    break

        # prova i separatori comuni
        for sep in [',', ';', '\t', '|']:
            try:
                df = pd.read_csv(file_path, sep=sep, header=header_row, encoding=enc)
                if len(df.columns) > 1:
                    logging.info(f"Letto {os.path.basename(file_path)} con separatore '{sep}' header riga {header_row}")
                    return df
            except Exception:
                continue

        logging.warning(f"Impossibile leggere {file_path} – restituisco DataFrame vuoto")
        return pd.DataFrame()

    def fase_1_ingestione(self):
        """Fase 1: Ingestione e normalizzazione dati - Versione Ottimizzata"""
        logging.info("📥 Fase 1 - Ingestione e normalizzazione dati")
        
        # Mappa dei file da caricare
        files = {
            'sales_raw': '01_raw_sales_export.csv',
            'sales_hist': '03_historical_sales.csv', 
            'clients_master': '04_master_client_anagraphics.csv',
            'products_master': '05_master_product_catalog.csv',
            'segments': '02_crm_client_segments.csv'
        }
        
        for key, filename in files.items():
            path = os.path.join(self.paths["sources"], filename)
            try:
                # PATCH FASE 0 (ingest robusto): usa reader specifico per vendite
                if key == 'sales_raw':
                    df_raw = load_sales_recent(path)
                elif key == 'sales_hist':
                    df_raw = load_sales_historical(path)
                else:
                    # PATCH FASE 0: usa reader robusto per i dataset di vendita
                    if key == "sales_raw":
                        df_raw = load_sales_recent(path)       # 01_raw_sales_export.csv
                    elif key == "sales_hist":
                        df_raw = load_sales_historical(path)   # 03_historical_sales.csv
                    else:
                        df_raw = self._smart_csv_reader(path)  # tutti gli altri invariati


                logging.info(f"[DEBUG:{filename}] Righe caricate: {len(df_raw)}")
                logging.info(f"[DEBUG:{filename}] Prime 3 righe:\n{df_raw.head(3)}")
                logging.info(f"[DEBUG:{filename}] Colonne originali: {list(df_raw.columns)}")

                if df_raw.empty:
                    logging.warning(f"File vuoto o non leggibile: {filename}")
                    self.data[key] = pd.DataFrame()
                    continue
                
                # SECONDO: applica il mapping delle colonne
                df_std = apply_column_mapping(key, df_raw)

                # TERZO: applica la standardizzazione per creare colonne _norm
                df_std = self._standardize_dataframe(df_std, key)

                # NORMALIZZAZIONI DI BASE
                if "cap" in df_std.columns:
                    df_std["cap"] = df_std["cap"].astype(str).str.extract(r"(\d+)", expand=False).fillna("").str.zfill(5)

                if "cliente" in df_std.columns:
                    df_std["cliente"] = df_std["cliente"].astype(str).str.strip()

                if "data" in df_std.columns and df_std["data"].dtype == 'object':
                    df_std["data"] = pd.to_datetime(df_std["data"], errors="coerce", dayfirst=True)

                for money in ["imponibile","iva","prezzo_unitario","clv"]:
                    if money in df_std.columns and pd.api.types.is_string_dtype(df_std[money]):
                        df_std[money] = (df_std[money]
                                            .str.replace("EUR", "", regex=False)
                                            .str.replace(",", ".", regex=False)
                                            .str.replace(" ", "", regex=False)
                                            .str.strip())
                        df_std[money] = pd.to_numeric(df_std[money], errors="coerce")

                for qcol in ["quantita"]:
                    if qcol in df_std.columns:
                        df_std[qcol] = pd.to_numeric(df_std[qcol], errors="coerce")

                self.data[key] = df_std
                logging.info(f"✅ Caricato: {filename} - Righe: {len(df_std)}")
                
            except Exception as e:
                if key == 'products_master' and 'No such file or directory' in str(e):
                    # File 05_ mancante: OK, sarà creato in Fase 3 con fallback
                    logging.warning(f"⚠️ File {filename} mancante: sarà creato via fallback in Fase 3")
                    canonical_cols = CANONICAL_MIN.get(key, [])
                    self.data[key] = pd.DataFrame(columns=canonical_cols)
                else:
                    logging.error(f"❌ Errore critico nel caricamento di {filename}: {e}", exc_info=True)
                    canonical_cols = CANONICAL_MIN.get(key, [])
                    self.data[key] = pd.DataFrame(columns=canonical_cols)
                                
        # Verifica
        for k in files.keys():
            dfk = self.data.get(k)
            if dfk is not None:
                logging.info(f"[CHECK:{k}] Righe: {len(dfk)} - Colonne: {list(dfk.columns)}")
            else:
                logging.info(f"[CHECK:{k}] Righe: 0")

    def _get_columns_for_filetype(self, file_type: str) -> Optional[List[str]]:
        """Restituisce le colonne da caricare per ottimizzare la memoria"""
        # Questa mappa può essere estesa in base alle esigenze
        column_map = {
            'vendite': ['cliente', 'codice', 'quantita', 'imponibile', 'data', 'cap'],
            'anagrafica': ['cliente', 'indirizzo', 'citta', 'cap', 'provincia', 'regione'],
            'prodotto': ['codice', 'nome_prodotto', 'categoria', 'classe_prodotto', 'prezzo_unitario'],
            'segmenti': ['id_contatto', 'cliente', 'rfm_class', 'cluster']
        }
        return column_map.get(file_type, None)

    def _get_optimal_dtypes(self, file_type: str) -> Dict[str, str]:
        """Restituisce i dtypes ottimali per tipo di file"""
        dtypes = {
            'vendite': {
                'cliente': 'category',
                'codice': 'category', 
                'quantita': 'float32',
                'imponibile': 'float32',
                'cap': 'category'
            },
            'anagrafica': {
                'cliente': 'category',
                'cap': 'category',
                'provincia': 'category',
                'regione': 'category'
            },
            'prodotto': {
                'codice': 'category',
                'categoria': 'category',
                'classe_prodotto': 'category'
            }
        }
        return dtypes.get(file_type, {})

    def _load_file_with_state(self, file_path: str, data_key: str) -> pd.DataFrame:
        """Carica file considerando lo stato dell'ultima esecuzione"""
        # Implementare logica di incremental loading basata sul timestamp
        # Per ora carica tutto
        return pd.read_csv(file_path, encoding='utf-8-sig')

    def _standardize_dataframe(self, df: pd.DataFrame, key: str) -> pd.DataFrame:
        """Standardizza il dataframe in base al tipo"""
        df = df.copy()
        
        # Normalizzazione nomi colonne
        df.columns = [col.lower().strip().replace(' ', '_') for col in df.columns]
        
        # Normalizzazione campi specifici
        if 'cliente' in df.columns:
            df['cliente_norm'] = self._normalize_cliente(df['cliente'])
        if 'cap' in df.columns:
            df['cap_norm'] = self._normalize_cap(df['cap'])
        if 'codice' in df.columns:
            df['codice_norm'] = self._normalize_codice(df['codice'])
            
        return df

    # ... [Implementazione delle funzioni di normalizzazione] ...
    def _normalize_cliente(self, series: pd.Series) -> pd.Series:
        """Normalizza i nomi dei clienti"""
        series = series.astype(str).str.replace(r"\s+", " ", regex=True)
        return series.str.strip().str.upper()

    def _normalize_cap(self, series: pd.Series) -> pd.Series:
        """Normalizza i CAP"""
        series = series.astype(str).str.extract(r"(\d+)", expand=False).fillna("")
        return series.str.zfill(5)

    def _normalize_codice(self, series: pd.Series) -> pd.Series:
        """Normalizza i codici prodotto"""
        series = series.astype(str).str.replace(r"\s+", " ", regex=True)
        series = series.str.strip().str.upper()
        return series.replace({"": pd.NA, "NAN": pd.NA, "NONE": pd.NA})

    def fase_2_mdm_clienti(self):
        """Fase 2: MDM Clienti con fuzzy matching vincolato per CAP"""
        logging.info("👥 Fase 2 - MDM Clienti: inizio")
        
        # 1. Raccolta dati clienti da tutte le fonti
        client_sources = self._estrai_dati_clienti()
        if client_sources.empty:
            logging.warning("Nessun dato cliente trovato")
            return
            
        # 2. Pulizia e normalizzazione
        client_sources_clean = self._pulisci_dati_clienti(client_sources)
        
        # 3. Clusterizzazione per CAP + Fuzzy Matching
        client_master = self._clusterizza_clienti_per_cap(client_sources_clean)
        
        # 4. Arricchimento con dati anagrafici
        client_master = self._arricchisci_dati_clienti(client_master)
        
        # 5. Assegnazione UUID deterministico
        client_master = self._assegna_uuid_clienti(client_master)
        
        self.master_records['customers'] = client_master
        logging.info(f"👥 MDM Clienti completato: {len(client_master)} clienti unici")

    def _estrai_dati_clienti(self) -> pd.DataFrame:
        """Estrai dati clienti da tutte le fonti disponibili"""
        client_dataframes = []
        
        # Da vendite recenti
        if 'sales_raw' in self.data:
            df = self.data['sales_raw'][['cliente_norm', 'cap_norm']].copy()
            df['source'] = 'vendite_recenti'
            client_dataframes.append(df)
        
        # Da vendite storiche
        if 'sales_hist' in self.data:
            df = self.data['sales_hist'][['cliente_norm', 'cap_norm']].copy()
            df['source'] = 'vendite_storiche'
            client_dataframes.append(df)
        
        # Da anagrafica master
        if 'clients_master' in self.data:
            df = self.data['clients_master'][['cliente_norm', 'cap_norm']].copy()
            df['source'] = 'anagrafica_master'
            client_dataframes.append(df)
        
        if not client_dataframes:
            return pd.DataFrame()
            
        return pd.concat(client_dataframes, ignore_index=True).drop_duplicates()

    def _clusterizza_clienti_per_cap(self, clients_df: pd.DataFrame) -> pd.DataFrame:
        """Clusterizza clienti per CAP con fuzzy matching efficiente"""
        from thefuzz import fuzz
        
        clustered_results = []
        total_groups = clients_df['cap_norm'].nunique()
        logger = ProgressLogger()
        
        # Raggruppa per CAP
        cap_groups = clients_df.groupby('cap_norm', group_keys=False)
        
        for i, (cap, group) in enumerate(cap_groups):
            logger.log_progress(i, total_groups, "Clusterizzazione clienti per CAP")
            
            if len(group) <= 1:
                # Caso semplice: un solo cliente per questo CAP
                group['cliente_canonico'] = group['cliente_norm']
                clustered_results.append(group)
                continue
                
            # Per gruppi più grandi, applica fuzzy matching
            unique_names = group['cliente_norm'].unique()
            name_mapping = {}
            
            # Pre-calcola le similarità in modo efficiente
            for i, name1 in enumerate(unique_names):
                if name1 in name_mapping:
                    continue
                    
                # Trova match simili
                similar_names = [name1]
                for name2 in unique_names[i+1:]:
                    if name2 in name_mapping:
                        continue
                        
                    # USIAMO TOKEN_SET_RATIO: più robusto per ordini diversi di parole
                    similarity = fuzz.token_set_ratio(name1, name2)
                    if similarity >= 90:  # Soglia alta per evitare falsi positivi
                        similar_names.append(name2)
                
                # Il nome canonico è il primo in ordine alfabetico del cluster
                canonical_name = min(similar_names)
                for name in similar_names:
                    name_mapping[name] = canonical_name
            
            # Applica il mapping
            group_copy = group.copy()
            group_copy['cliente_canonico'] = group_copy['cliente_norm'].map(name_mapping)
            clustered_results.append(group_copy)
        
        return pd.concat(clustered_results, ignore_index=True)

    def _pulisci_dati_clienti(self, clients_df: pd.DataFrame) -> pd.DataFrame:
        """Pulisce e prepara i dati clienti"""
        clients_df = clients_df.copy()
        
        # Rimuovi righe con dati mancanti essenziali
        clients_df = clients_df.dropna(subset=['cliente_norm', 'cap_norm'])
        
        # Rimuovi duplicati
        clients_df = clients_df.drop_duplicates(subset=['cliente_norm', 'cap_norm'])
        
        return clients_df

    def _arricchisci_dati_clienti(self, clients_df: pd.DataFrame) -> pd.DataFrame:
        """Arricchisce i dati clienti con informazioni aggiuntive"""
        clients_df = clients_df.copy()
        
        # Qui aggiungeremo dopo i merge con anagrafica completa
        # Per ora restituiamo il dataframe base
        return clients_df

    def _assegna_uuid_clienti(self, clients_df: pd.DataFrame) -> pd.DataFrame:
        """Assegna UUID deterministico basato su CAP e nome canonico"""
        clients_df = clients_df.copy()
        
        # Genera UUID deterministico
        clients_df['customer_uuid'] = clients_df.apply(
            lambda x: str(uuid.uuid5(NEXUS_NAMESPACE, f"customer|{x['cap_norm']}|{x['cliente_canonico']}"))
            if pd.notna(x['cap_norm']) and pd.notna(x['cliente_canonico']) 
            else None,
            axis=1
        )
        
        # Mantieni solo un record per UUID
        result = clients_df.drop_duplicates('customer_uuid').copy()
        
        return result
    
    def _crea_anagrafica_clienti_master(self) -> pd.DataFrame:
        """Crea anagrafica clienti master unificato - 4 fonti enterprise MDM"""
        logging.info("🏢 MDM Enterprise: Unificazione 4 fonti clienti")
        
        # STEP 1: Base transazionale (fonte verità)
        base_transazionale = self._crea_base_transazionale()
        if base_transazionale.empty:
            logging.warning("Nessun cliente transazionale trovato")
            return pd.DataFrame()
        
        logging.info(f"✅ Base transazionale: {len(base_transazionale)} clienti")
        
        # STEP 2: Arricchimento CRM (segmentazioni + contatti)
        arricchito_crm = self._arricchisci_con_crm(base_transazionale)
        logging.info(f"✅ Arricchimento CRM completato")
        
        # STEP 3: Arricchimento geografico (dati precisi)
        arricchito_geo = self._arricchisci_con_geografia(arricchito_crm)
        logging.info(f"✅ Arricchimento geografico completato")
        
        # STEP 4: Aggiungi prospects che non hanno mai comprato
        master_completo = self._aggiungi_prospects_only(arricchito_geo)
        logging.info(f"✅ Master completo: {len(master_completo)} clienti totali")
        
        # STEP 5: Audit e validazione
        master_validato = self._valida_master_clienti(master_completo)
        
        return master_validato

    def _crea_base_transazionale(self) -> pd.DataFrame:
        """Crea base clienti da vendite totali (01+03) - fonte verità"""
        import pandas as pd
        
        clienti_base = []
        
        # Da vendite recenti
        if 'sales_raw' in self.data and not self.data['sales_raw'].empty:
            recenti = self.data['sales_raw'][['cliente_norm', 'cap_norm']].drop_duplicates()
            recenti['fonte_transazionale'] = 'vendite_recenti'
            recenti['data_prima_transazione'] = self.data['sales_raw'].groupby(['cliente_norm', 'cap_norm'])['data'].min().values
            recenti['data_ultima_transazione'] = self.data['sales_raw'].groupby(['cliente_norm', 'cap_norm'])['data'].max().values
            clienti_base.append(recenti)
        
        # Da vendite storiche
        if 'sales_hist' in self.data and not self.data['sales_hist'].empty:
            storiche = self.data['sales_hist'][['cliente_norm', 'cap_norm']].drop_duplicates()
            storiche['fonte_transazionale'] = 'vendite_storiche'
            storiche['data_prima_transazione'] = self.data['sales_hist'].groupby(['cliente_norm', 'cap_norm'])['data'].min().values
            storiche['data_ultima_transazione'] = self.data['sales_hist'].groupby(['cliente_norm', 'cap_norm'])['data'].max().values
            clienti_base.append(storiche)
        
        if not clienti_base:
            return pd.DataFrame()
        
        # Unifica e risolvi overlap
        base_unificata = pd.concat(clienti_base, ignore_index=True)
        
        # Risolvi duplicati mantenendo data più recente
        base_definitiva = (base_unificata
                        .sort_values('data_ultima_transazione', ascending=False)
                        .drop_duplicates(['cliente_norm', 'cap_norm'], keep='first'))
        
        # Genera UUID deterministico
        base_definitiva['customer_uuid'] = base_definitiva.apply(
            lambda x: str(uuid.uuid5(NEXUS_NAMESPACE, f"customer|{x['cap_norm']}|{x['cliente_norm']}")),
            axis=1
        )
        
        return base_definitiva

    def _arricchisci_con_crm(self, base_df: pd.DataFrame) -> pd.DataFrame:
        """Arricchisce con dati CRM (02_) via ID_Contatto o fuzzy"""
        crm_data = self.data.get('segments', pd.DataFrame())
        if crm_data.empty:
            logging.warning("File CRM (02_) non disponibile")
            return base_df
        
        from thefuzz import fuzz
        result_rows = []
        
        for _, cliente in base_df.iterrows():
            # Cerca match per CAP esatto nel CRM
            candidates = crm_data[crm_data['cap_norm'] == cliente['cap_norm']]
            
            if candidates.empty:
                # Nessun match CRM, mantieni dati base
                row = cliente.to_dict()
                row.update({
                    'email': '', 'telefono': '', 'tipo_cliente': '',
                    'rfm_class': '', 'abc_xyz_class': '', 'clv': None,
                    'segmento': '', 'email_comunicazione': ''
                })
            else:
                # Fuzzy match su nome cliente
                best_match = None
                best_score = 0
                
                for _, candidate in candidates.iterrows():
                    score = fuzz.token_set_ratio(cliente['cliente_norm'], candidate['cliente_norm'])
                    if score > best_score:
                        best_score = score
                        best_match = candidate
                
                row = cliente.to_dict()
                if best_match is not None and best_score >= 85:
                    # Match CRM trovato
                    row.update({
                        'email': str(best_match.get('email', '')).strip(),
                        'telefono': str(best_match.get('telefono', '')).strip(),
                        'tipo_cliente': str(best_match.get('tipo_cliente', '')).strip(),
                        'rfm_class': str(best_match.get('rfm_class', '')).strip(),
                        'abc_xyz_class': str(best_match.get('abc_xyz_class', '')).strip(),
                        'clv': best_match.get('clv'),
                        'segmento': str(best_match.get('segmento', '')).strip(),
                        'email_comunicazione': str(best_match.get('email_comunicazione', '')).strip()
                    })
                else:
                    # Nessun match CRM sufficientemente buono
                    row.update({
                        'email': '', 'telefono': '', 'tipo_cliente': '',
                        'rfm_class': '', 'abc_xyz_class': '', 'clv': None,
                        'segmento': '', 'email_comunicazione': ''
                    })
            
            result_rows.append(row)
        
        return pd.DataFrame(result_rows)

    def _arricchisci_con_geografia(self, crm_arricchito_df: pd.DataFrame) -> pd.DataFrame:
        """Arricchisce con dati geografici (04_) via fuzzy match"""
        geo_data = self.data.get('clients_master', pd.DataFrame())
        if geo_data.empty:
            logging.warning("File geografico (04_) non disponibile")
            return crm_arricchito_df
        
        from thefuzz import fuzz
        result_rows = []
        
        for _, cliente in crm_arricchito_df.iterrows():
            # Cerca match geografico per CAP esatto
            candidates = geo_data[geo_data['cap_norm'] == cliente['cap_norm']]
            
            if candidates.empty:
                # Nessun match geografico
                row = cliente.to_dict()
                row.update({
                    'indirizzo': '', 'citta': '', 'provincia': '', 'regione': '',
                    'latitudine': None, 'longitudine': None, 'superficie_kmq': None,
                    'cluster_m': '', 'nome_mercato': '', 'cluster_g': '', 'nome_geoagrafico': ''
                })
            else:
                # Fuzzy match geografico
                best_match = None
                best_score = 0
                
                for _, candidate in candidates.iterrows():
                    score = fuzz.token_set_ratio(cliente['cliente_norm'], candidate['cliente_norm'])
                    if score > best_score:
                        best_score = score
                        best_match = candidate
                
                row = cliente.to_dict()
                if best_match is not None and best_score >= 85:
                    # Match geografico trovato - CONVERSIONE ESPLICITA A STRING
                    row.update({
                        'indirizzo': str(best_match.get('indirizzo_cliente', '') if pd.isna(best_match.get('indirizzo_cliente')) is False else '').strip(),
                        'citta': str(best_match.get('citta', '') if pd.isna(best_match.get('citta')) is False else '').strip(),
                        'provincia': str(best_match.get('provincia_nome', '') if pd.notna(best_match.get('provincia_nome')) else best_match.get('provincia_sigla', '')).strip(),  # FIX SERIES
                        'regione': str(best_match['regione'] if 'regione' in best_match.index else '').strip(),       # FIX SERIES
                        'latitudine': best_match.get('latitudine'),
                        'longitudine': best_match.get('longitudine'),
                        'superficie_kmq': best_match.get('superficie_kmq'),
                        'cluster_m': str(best_match.get('cluster_m', '')).strip(),
                        'nome_mercato': str(best_match.get('nome_mercato', '')).strip(),
                        'cluster_g': str(best_match.get('cluster_g', '')).strip(),
                        'nome_geoagrafico': str(best_match.get('nome_geoagrafico', '')).strip()
                    })
                else:
                    # Nessun match geografico sufficientemente buono
                    row.update({
                        'indirizzo': '', 'citta': '', 'provincia': '', 'regione': '',
                        'latitudine': None, 'longitudine': None, 'superficie_kmq': None,
                        'cluster_m': '', 'nome_mercato': '', 'cluster_g': '', 'nome_geoagrafico': ''
                    })
            
            result_rows.append(row)
        
        return pd.DataFrame(result_rows)

    def _aggiungi_prospects_only(self, geo_arricchito_df: pd.DataFrame) -> pd.DataFrame:
        """Aggiungi prospects CRM che non hanno mai comprato"""
        crm_data = self.data.get('segments', pd.DataFrame())
        if crm_data.empty:
            return geo_arricchito_df
        
        # Trova prospects che non sono nei clienti transazionali
        clienti_esistenti = set(zip(geo_arricchito_df['cliente_norm'], geo_arricchito_df['cap_norm']))
        prospects_only = []
        
        for _, prospect in crm_data.iterrows():
            prospect_key = (prospect['cliente_norm'], prospect['cap_norm'])
            if prospect_key not in clienti_esistenti:
                # Prospect che non ha mai comprato
                prospect_row = {
                    'cliente_norm': prospect['cliente_norm'],
                    'cap_norm': prospect['cap_norm'],
                    'fonte_transazionale': 'prospect_only',
                    'data_prima_transazione': None,
                    'data_ultima_transazione': None,
                    'customer_uuid': str(uuid.uuid5(NEXUS_NAMESPACE, f"prospect|{prospect['cap_norm']}|{prospect['cliente_norm']}")),
                    'email': str(prospect.get('email', '')).strip(),
                    'telefono': str(prospect.get('telefono', '')).strip(),
                    'tipo_cliente': str(prospect.get('tipo_cliente', '')).strip(),
                    'rfm_class': str(prospect.get('rfm_class', '')).strip(),
                    'abc_xyz_class': str(prospect.get('abc_xyz_class', '')).strip(),
                    'clv': prospect.get('clv'),
                    'segmento': str(prospect.get('segmento', '')).strip(),
                    'email_comunicazione': str(prospect.get('email_comunicazione', '')).strip(),
                    # Geografia vuota per prospects
                    'indirizzo': '', 'citta': '', 'provincia': '', 'regione': '',
                    'latitudine': None, 'longitudine': None, 'superficie_kmq': None,
                    'cluster_m': '', 'nome_mercato': '', 'cluster_g': '', 'nome_geoagrafico': ''
                }
                prospects_only.append(prospect_row)
        
        if prospects_only:
            prospects_df = pd.DataFrame(prospects_only)
            return pd.concat([geo_arricchito_df, prospects_df], ignore_index=True)
        
        return geo_arricchito_df

    def _valida_master_clienti(self, master_df: pd.DataFrame) -> pd.DataFrame:
        """Validazione finale master clienti"""
        if master_df.empty:
            return master_df
        
        # Audit counts
        transazionali = len(master_df[master_df['fonte_transazionale'] != 'prospect_only'])
        prospects = len(master_df[master_df['fonte_transazionale'] == 'prospect_only'])
        con_provincia = len(master_df[master_df['provincia'].notna() & (master_df['provincia'] != '')])
        con_email = len(master_df[master_df['email'].notna() & (master_df['email'] != '')])
        
        logging.info(f"📊 AUDIT MASTER CLIENTI:")
        logging.info(f"   Clienti transazionali: {transazionali}")
        logging.info(f"   Prospects only: {prospects}")
        logging.info(f"   Con provincia: {con_provincia}")
        logging.info(f"   Con email: {con_email}")
        
        return master_df

    def _aggiungi_metriche_temporali_clienti(self, clienti_df: pd.DataFrame) -> pd.DataFrame:
        """Calcola data primo/ultimo ordine per cliente"""
        from datetime import datetime
        
        # Combina tutte le vendite
        vendite_recenti = self.data.get('sales_raw', pd.DataFrame())
        vendite_storiche = self.data.get('sales_hist', pd.DataFrame()) 
        
        tutte_vendite = []
        if not vendite_recenti.empty and 'data' in vendite_recenti.columns:
            tutte_vendite.append(vendite_recenti[['cliente_norm', 'cap_norm', 'data']])
        if not vendite_storiche.empty and 'data' in vendite_storiche.columns:
            tutte_vendite.append(vendite_storiche[['cliente_norm', 'cap_norm', 'data']])
        
        if not tutte_vendite:
            clienti_df['data_primo_ordine'] = pd.NaT
            clienti_df['data_ultimo_ordine'] = pd.NaT
            return clienti_df
        
        vendite_unite = pd.concat(tutte_vendite, ignore_index=True)
        vendite_unite['data'] = pd.to_datetime(vendite_unite['data'], errors='coerce')
        
        # Calcola min/max per cliente canonico
        metriche_tempo = (vendite_unite
                        .merge(clienti_df[['cliente_norm', 'cap_norm', 'cliente_canonico']], 
                            on=['cliente_norm', 'cap_norm'], how='inner')
                        .groupby('cliente_canonico')['data']
                        .agg(data_primo_ordine='min', data_ultimo_ordine='max')
                        .reset_index())
        
        # Merge con clienti
        result = clienti_df.merge(metriche_tempo, on='cliente_canonico', how='left')
        
        return result

    def _merge_anagrafica_geografica(self, clienti_df: pd.DataFrame, anagrafica_df: pd.DataFrame) -> pd.DataFrame:
        """Merge con file 04_ usando fuzzy matching per nome + CAP esatto"""
        from thefuzz import fuzz
        
        result_rows = []
        
        for _, cliente in clienti_df.iterrows():
            # Cerca match per CAP esatto
            candidates = anagrafica_df[anagrafica_df['cap_norm'] == cliente['cap_norm']]
            
            if candidates.empty:
                # Nessun match per CAP, usa dati base
                row = cliente.to_dict()
                row.update({
                    'id_contatto': '', 'indirizzo': '', 'citta': '', 'provincia': '',
                    'regione': '', 'latitudine': None, 'longitudine': None,
                    'superficie_kmq': None, 'cluster_m': '', 'nome_mercato': '',
                    'cluster_g': '', 'nome_geoagrafico': ''
                })
            else:
                # Fuzzy match su nome cliente
                best_match = None
                best_score = 0
                
                for _, candidate in candidates.iterrows():
                    score = fuzz.token_set_ratio(cliente['cliente_canonico'], candidate['cliente_norm'])
                    if score > best_score:
                        best_score = score
                        best_match = candidate
                
                row = cliente.to_dict()
                if best_match is not None and best_score >= 85:
                    # Match trovato, aggiungi dati geografici
                    row.update({
                        'id_contatto': best_match.get('id_contatto', ''),
                        'indirizzo': best_match.get('indirizzo', ''),
                        'citta': best_match.get('citta', ''),
                        'provincia': best_match.get('provincia', ''),
                        'regione': best_match.get('regione', ''),
                        'latitudine': best_match.get('latitudine'),
                        'longitudine': best_match.get('longitudine'),
                        'superficie_kmq': best_match.get('superficie_kmq'),
                        'cluster_m': best_match.get('cluster_m', ''),
                        'nome_mercato': best_match.get('nome_mercato', ''),
                        'cluster_g': best_match.get('cluster_g', ''),
                        'nome_geoagrafico': best_match.get('nome_geoagrafico', '')
                    })
                else:
                    # Nessun match sufficiente
                    row.update({
                        'id_contatto': '', 'indirizzo': '', 'citta': '', 'provincia': '',
                        'regione': '', 'latitudine': None, 'longitudine': None,
                        'superficie_kmq': None, 'cluster_m': '', 'nome_mercato': '',
                        'cluster_g': '', 'nome_geoagrafico': ''
                    })
            
            result_rows.append(row)
        
        return pd.DataFrame(result_rows)

    def _merge_segmentazioni_crm(self, clienti_df: pd.DataFrame, segmentazioni_df: pd.DataFrame) -> pd.DataFrame:
        """Merge con file 02_ per segmentazioni CRM"""
        from thefuzz import fuzz
        
        result_rows = []
        
        for _, cliente in clienti_df.iterrows():
            # Cerca match per CAP esatto
            candidates = segmentazioni_df[segmentazioni_df['cap_norm'] == cliente['cap_norm']]
            
            if candidates.empty:
                # Nessun match, usa dati base
                row = cliente.to_dict()
                row.update({
                    'email': '', 'telefono': '', 'tipo_cliente': '',
                    'rfm_class': '', 'abc_xyz_class': '', 'cluster': '',
                    'segmento': '', 'clv': None, 'email_comunicazione': ''
                })
            else:
                # Fuzzy match su nome cliente
                best_match = None
                best_score = 0
                
                for _, candidate in candidates.iterrows():
                    score = fuzz.token_set_ratio(cliente['cliente_canonico'], candidate['cliente_norm'])
                    if score > best_score:
                        best_score = score
                        best_match = candidate
                
                row = cliente.to_dict()
                if best_match is not None and best_score >= 85:
                    # Match trovato, aggiungi segmentazioni
                    row.update({
                        'email': best_match.get('email', ''),
                        'telefono': best_match.get('telefono', ''),
                        'tipo_cliente': best_match.get('tipo_cliente', ''),
                        'rfm_class': best_match.get('rfm_class', ''),
                        'abc_xyz_class': best_match.get('abc_xyz_class', ''),
                        'cluster': best_match.get('cluster', ''),
                        'segmento': best_match.get('segmento', ''),
                        'clv': best_match.get('clv'),
                        'email_comunicazione': best_match.get('email_comunicazione', '')
                    })
                else:
                    # Nessun match sufficiente
                    row.update({
                        'email': '', 'telefono': '', 'tipo_cliente': '',
                        'rfm_class': '', 'abc_xyz_class': '', 'cluster': '',
                        'segmento': '', 'clv': None, 'email_comunicazione': ''
                    })
            
            result_rows.append(row)
        
        return pd.DataFrame(result_rows)

    def _cluster_clients_by_cap(self, clients_df: pd.DataFrame) -> pd.DataFrame:
        """Clusterizza clienti per CAP con fuzzy matching"""
        clustered_clients = []
        
        for cap, cap_group in clients_df.groupby('cap_norm'):
            if len(cap_group) > 0:
                cap_cluster = self._fuzzy_match_within_cap(cap_group)
                clustered_clients.append(cap_cluster)
        
        return pd.concat(clustered_clients, ignore_index=True)

    def _fuzzy_match_within_cap(self, cap_group: pd.DataFrame) -> pd.DataFrame:
        """Fuzzy matching all'interno di un gruppo CAP"""
        # Implementazione efficiente del fuzzy matching
        # Utilizza tecniche vettorializzate invece di loop
        pass

    def fase_3_mdm_prodotti(self):
        """Fase 3: MDM Prodotti - Versione semplificata per fallback"""
        logging.info("📦 Fase 3 - MDM Prodotti: inizio")
        
        products_df = self.data.get('products_master', pd.DataFrame())
        
        # Se non esiste catalogo ufficiale, crea fallback
        if products_df.empty:
            logging.warning("📦 Catalogo prodotti mancante: creo fallback da vendite recenti")
            recenti = self.data.get('sales_raw', pd.DataFrame())
            
            if recenti.empty:
                logging.error("❌ Impossibile creare fallback: vendite recenti vuote")
                return
                
            fallback_df = build_fallback_product_master(recenti)
            
            if fallback_df.empty:
                logging.error("❌ Fallback prodotti vuoto")
                return
                
            # Aggiungi UUID deterministico
            fallback_df['product_uuid'] = fallback_df['codice_norm'].apply(
                lambda x: str(uuid.uuid5(NEXUS_NAMESPACE, f"product|{x}")) if pd.notna(x) else None
            )
            
            self.master_records['products'] = fallback_df
            logging.info(f"✅ Catalogo fallback completato: {len(fallback_df)} prodotti")
            
        else:
            # Flusso catalogo ufficiale (non implementato in questa versione)
            logging.info("📦 Catalogo ufficiale rilevato - flusso non implementato")
            self.master_records['products'] = pd.DataFrame()

    def _prepara_dati_prodotti(self) -> pd.DataFrame:
        """Prepara il dataframe base dei prodotti"""
        products_df = self.data.get('products_master', pd.DataFrame()).copy()
        
        if products_df.empty:
            return pd.DataFrame()
        
        # Se è fallback, restituisci così com'è
        if 'fonte' in products_df.columns:
            logging.info("Usando catalogo fallback completo")
            return products_df
            
        # Se è catalogo ufficiale, applica normalizzazioni
        if 'codice_attualizzato' in products_df.columns:
            products_df['codice'] = products_df['codice_attualizzato'].fillna(products_df.get('codice', ''))
        
        if 'codice' in products_df.columns:
            products_df['codice_norm'] = self._normalize_codice(products_df['codice'])
        
        return products_df[['codice_norm', 'nome_prodotto', 'categoria', 'classe_prodotto', 'prezzo_unitario']]
       
    def _calcola_prezzi_medi(self, products_df: pd.DataFrame) -> pd.DataFrame:
        """Calcola i prezzi medi dai dati di vendita"""
        vendite_recenti = self.data.get('sales_raw', pd.DataFrame())
        vendite_storiche = self.data.get('sales_hist', pd.DataFrame())
        
        if vendite_recenti.empty and vendite_storiche.empty:
            return products_df
            
        # Combina tutte le vendite
        tutte_vendite = pd.concat([vendite_recenti, vendite_storiche], ignore_index=True)
        
        # Calcola prezzo medio per codice
        prezzi_medi = (tutte_vendite
                      .groupby('codice_norm')
                      .apply(lambda x: (x['imponibile'] / x['quantita']).mean() 
                             if 'imponibile' in x.columns and 'quantita' in x.columns 
                             else pd.NA)
                      .round(2)
                      .rename('prezzo_unitario_medio'))
        
        # Merge con prodotti
        products_df = products_df.merge(prezzi_medi, on='codice_norm', how='left')
        
        # Usa prezzo medio dove manca prezzo unitario
        if 'prezzo_unitario' in products_df.columns:
            mask = products_df['prezzo_unitario'].isna() | (products_df['prezzo_unitario'] == 0)
            products_df.loc[mask, 'prezzo_unitario'] = products_df.loc[mask, 'prezzo_unitario_medio']
        
        return products_df

    def _processa_prodotti_mancanti(self, products_df: pd.DataFrame) -> pd.DataFrame:
        """Processa i prodotti presenti nelle vendite ma non nel catalogo"""
        vendite_recenti = self.data.get('sales_raw', pd.DataFrame())
        vendite_storiche = self.data.get('sales_hist', pd.DataFrame())
        
        if vendite_recenti.empty and vendite_storiche.empty:
            return products_df
            
        # Trova codici nelle vendite ma non nel catalogo
        codici_vendite = set(vendite_recenti['codice_norm'].unique()) | set(vendite_storiche['codice_norm'].unique())
        codici_catalogo = set(products_df['codice_norm'].unique())
        codici_mancanti = codici_vendite - codici_catalogo
        
        if not codici_mancanti:
            return products_df
            
        # Crea nuovi record per prodotti mancanti
        nuovi_prodotti = []
        for codice in codici_mancanti:
            nuovo_prodotto = {
                'codice_norm': codice,
                'nome_prodotto': f"Prodotto {codice}",
                'categoria': 'DA CLASSIFICARE',
                'classe_prodotto': 'DA CLASSIFICARE',
                'prezzo_unitario': self._trova_prezzo_per_codice(codice)
            }
            nuovi_prodotti.append(nuovo_prodotto)
        
        # Aggiungi al catalogo
        nuovi_df = pd.DataFrame(nuovi_prodotti)
        return pd.concat([products_df, nuovi_df], ignore_index=True)

    def _trova_prezzo_per_codice(self, codice: str) -> float:
        """Trova il prezzo per un codice prodotto"""
        vendite_recenti = self.data.get('sales_raw', pd.DataFrame())
        vendite_storiche = self.data.get('sales_hist', pd.DataFrame())
        
        tutte_vendite = pd.concat([vendite_recenti, vendite_storiche], ignore_index=True)
        vendite_codice = tutte_vendite[tutte_vendite['codice_norm'] == codice]
        
        if not vendite_codice.empty and 'imponibile' in vendite_codice.columns and 'quantita' in vendite_codice.columns:
            prezzi = vendite_codice['imponibile'] / vendite_codice['quantita']
            return round(prezzi.mean(), 2)
        
        return 0.0

    def _assegna_uuid_prodotti(self, products_df: pd.DataFrame) -> pd.DataFrame:
        """Assegna UUID deterministico ai prodotti"""
        products_df = products_df.copy()
        products_df['product_uuid'] = products_df['codice_norm'].apply(
            lambda x: str(uuid.uuid5(NEXUS_NAMESPACE, f"product|{x}")) if pd.notna(x) else None
        )
        return products_df

    def fase_4_arricchimento(self):
        """Fase 4: Arricchimento dati con UUID e metadati"""
        logging.info("🎨 Fase 4 - Arricchimento: inizio")
        
        # Arricchisci vendite recenti
        if 'sales_raw' in self.data:
            self.data['sales_raw_enriched'] = self._arricchisci_vendite(
                self.data['sales_raw'], 'recenti'
            )
        
        # Arricchisci vendite storiche
        if 'sales_hist' in self.data:
            self.data['sales_hist_enriched'] = self._arricchisci_vendite(
                self.data['sales_hist'], 'storiche'
            )
            
        logging.info("🎨 Arricchimento completato")

    def _arricchisci_vendite(self, vendite_df: pd.DataFrame, tipo: str) -> pd.DataFrame:
        """Arricchisce i dati di vendita con UUID e metadati"""
        df = vendite_df.copy()
        
        # Aggiungi UUID clienti
        if 'customers' in self.master_records:
            clienti = self.master_records['customers']
            df = df.merge(
                clienti[['cliente_norm', 'cap_norm', 'customer_uuid']],
                on=['cliente_norm', 'cap_norm'],
                how='left'
            )
        
        # Aggiungi UUID prodotti
        if 'products' in self.master_records:
            prodotti = self.master_records['products']
            df = df.merge(
                prodotti[['codice_norm', 'product_uuid']],
                on='codice_norm',
                how='left'
            )
        
        # Aggiungi metadati temporali
        if 'data' in df.columns:
            df = self._aggiungi_metadati_temporali(df)
        
        return df

    def _aggiungi_metadati_temporali(self, df: pd.DataFrame) -> pd.DataFrame:
        """Aggiunge metadati temporali al dataframe"""
        df = df.copy()
        df['data'] = pd.to_datetime(df['data'], errors='coerce')
        
        # Feature temporali richieste dal PRD
        df['anno'] = df['data'].dt.year
        df['mese'] = df['data'].dt.month
        df['giorno_anno'] = df['data'].dt.dayofyear
        df['settimana_anno'] = df['data'].dt.isocalendar().week
        df['trimestre'] = df['data'].dt.quarter
        df['semestre'] = (df['data'].dt.month - 1) // 6 + 1
        
        # Settimana del mese (1-5)
        df['settimana_mese'] = (df['data'].dt.day - 1) // 7 + 1
        
        return df

    def fase_5_ricostruzione_storico(self):
        """Fase 5: Ricostruzione dati storici con imponibile"""
        logging.info("🕰️ Fase 5 - Ricostruzione storico: inizio")
        
        if 'sales_hist_enriched' not in self.data:
            logging.warning("Nessun dato storico da ricostruire")
            return
            
        storico_df = self.data['sales_hist_enriched'].copy()

        # --- FIX: garantisci la presenza di 'imponibile' ---
        if 'imponibile' not in storico_df.columns:
            storico_df['imponibile'] = pd.NA          # o 0.0 se preferisci
            logging.warning("Colonna 'imponibile' assente nel dataset storico: creata vuota.")
        
        # Ricostruisci imponibile dove mancante
        storico_df = self._ricostruisci_imponibile(storico_df)
        
        # Aggiungi flag di ricostruzione
        storico_df = self._aggiungi_flag_ricostruzione(storico_df)
        
        self.data['sales_hist_reconstructed'] = storico_df
        logging.info(f"🕰️ Ricostruiti {len(storico_df)} record storici")

    def _ricostruisci_imponibile(self, df: pd.DataFrame) -> pd.DataFrame:
        df = df.copy()
        if 'imponibile' not in df.columns:
            df['imponibile'] = pd.NA

        # unisci il price-catalogo arricchito
        df = df.merge(
            self.master_records['products'][['codice_norm','median_price']],
            on='codice_norm', how='left'
        )

        mask = df['imponibile'].isna() | (df['imponibile'] == 0)
        df.loc[mask, 'imponibile'] = (
            df.loc[mask, 'quantita'] * df.loc[mask, 'median_price']
        ).round(2)

        df.drop(columns='median_price', inplace=True)
        return df

    def _aggiungi_flag_ricostruzione(self, df: pd.DataFrame) -> pd.DataFrame:
        """Aggiungi flag per tracciare i dati ricostruiti"""
        df = df.copy()
        df['_dato_ricostruito'] = df['imponibile'].isna() | (df['imponibile'] == 0)
        df['_timestamp_ricostruzione'] = datetime.now()
        return df

    def _reconstruct_historical_amounts(self, historical_data: pd.DataFrame, 
                                      products_master: pd.DataFrame) -> pd.DataFrame:
        """Ricostruisce gli importi storici"""
        # Merge con prezzi medi dei prodotti
        merged_data = historical_data.merge(
            products_master[['codice_norm', 'prezzo_unitario_medio']],
            on='codice_norm',
            how='left'
        )
        
        # Calcolo imponibile ricostruito
        merged_data['imponibile_ricostruito'] = (
            merged_data['quantita'] * merged_data['prezzo_unitario_medio']
        ).round(2)
        
        # Aggiungi flag di ricostruzione
        merged_data['_imponibile_calcolato'] = True
        merged_data['_prezzo_unitario_medio_utilizzato'] = merged_data['prezzo_unitario_medio']
        
        return merged_data

    def fase_6_creazione_dataset(self):
        """Fase 6: Creazione dataset finali secondo PRD"""
        logging.info("📊 Fase 6 - Creazione dataset: inizio")
        
        # 1. Vendite recenti (originali)
        df_vendite_recenti = self._prepara_vendite_recenti()
        
        # 2. Vendite storiche ricostruite
        df_vendite_storiche = self._prepara_vendite_storiche()
        
        # 3. Dataset completo unificato
        df_completo = self._crea_dataset_completo(df_vendite_recenti, df_vendite_storiche)
        
        self.master_records.update({
            'vendite_recenti': df_vendite_recenti,
            'vendite_storiche': df_vendite_storiche,
            'vendite_completo': df_completo
        })
        
        logging.info("📊 Dataset creati con successo")

    def _prepara_vendite_recenti(self) -> pd.DataFrame:
        """Prepara il dataset delle vendite recenti (07/2024-07/2025)"""
        if 'sales_raw_enriched' not in self.data:
            return pd.DataFrame()
            
        df = self.data['sales_raw_enriched'].copy()
        
        # Filtra per periodo (da implementare se necessario)
        # Aggiungi flag periodo
        df['periodo_dato'] = 'Originale'
        
        return df

    def _prepara_vendite_storiche(self) -> pd.DataFrame:
        """Prepara il dataset delle vendite storiche ricostruite (01/2022-06/2024)"""
        if 'sales_hist_reconstructed' not in self.data:
            return pd.DataFrame()
            
        df = self.data['sales_hist_reconstructed'].copy()
        
        # Aggiungi flag periodo
        df['periodo_dato'] = 'Imputato'
        
        return df

    def _crea_dataset_completo(self, recenti: pd.DataFrame, storiche: pd.DataFrame) -> pd.DataFrame:
        """Crea il dataset completo unificato"""
        if recenti.empty and storiche.empty:
            return pd.DataFrame()
            
        # Unisci i dataset
        colonne_comuni = list(set(recenti.columns) & set(storiche.columns))
        
        if colonne_comuni:
            df_completo = pd.concat([
                recenti[colonne_comuni],
                storiche[colonne_comuni]
            ], ignore_index=True)
            
            return df_completo
        
        return pd.DataFrame()

    def fase_7_export(self):
        """Fase 7: Export dataset finali"""
        logging.info("💾 Fase 7 - Export dati: inizio")
        
        # Crea directory export se non esiste
        os.makedirs(self.paths['exports'], exist_ok=True)
        
        # Dataset da esportare secondo PRD
        # Crea anagrafica clienti completa
        anagrafica_clienti_master = self._crea_anagrafica_clienti_master()

        datasets_export = {
            'DF_VENDITE_RECENTI': self.master_records.get('vendite_recenti'),
            'DF_VENDITE_STORICHE_RICOSTRUITE': self.master_records.get('vendite_storiche'),
            'DF_VENDITE_COMPLESSIVO': self.master_records.get('vendite_completo'),
            'MASTER_ANAGRAFICA_CLIENTI': anagrafica_clienti_master,
            'MASTER_ANAGRAFICA_PRODOTTI': self.master_records.get('products')
        }
        
        for nome, dataset in datasets_export.items():
            if dataset is not None and not dataset.empty:
                try:
                    self._export_dataset(dataset, nome)
                    logging.info(f"💾 Esportato: {nome} - {len(dataset)} righe")
                except Exception as e:
                    logging.error(f"❌ Errore export {nome}: {e}")
            else:
                logging.warning(f"⚠️ Dataset vuoto o mancante: {nome}")

    def _export_dataset(self, dataset: pd.DataFrame, nome: str):
        """Esporta un dataset in CSV"""
        percorso = os.path.join(self.paths['exports'], f"{nome}.csv")
        
        # Ottimizza per export
        dataset_export = dataset.copy()
        for col in dataset_export.columns:
            if dataset_export[col].dtype.name == 'category':
                dataset_export[col] = dataset_export[col].astype(str)
        
        dataset_export.to_csv(percorso, index=False, encoding='utf-8-sig', sep=';')


# Funzioni di utilità canoniche (mantenute dalla versione precedente)
def _canon_space(s: pd.Series) -> pd.Series:
    s = s.astype(str).str.replace(r"\s+", " ", regex=True)
    return s.str.strip()

def cliente_norm(s: pd.Series) -> pd.Series:
    s = _canon_space(s)
    return s.str.upper()

def cap_norm(s: pd.Series) -> pd.Series:
    s = s.astype(str).str.extract(r"(\d+)", expand=False).fillna("")
    return s.str.zfill(5)

def codice_norm(s: pd.Series) -> pd.Series:
    s = _canon_space(s).str.upper()
    s = s.replace({"": pd.NA, "NAN": pd.NA})
    return s

def main():
    """Funzione principale"""
    try:
        etl = NexusETL(config.paths)
        etl.run_pipeline()
    except Exception as e:
        logging.error(f"❌ Errore critico nell'esecuzione: {e}", exc_info=True)
        raise

if __name__ == "__main__":
    main()