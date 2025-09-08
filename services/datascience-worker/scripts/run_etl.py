# services/datascience-worker/scripts/run_etl.py
# Versione FINALE 3.0 - Implementazione 100% conforme al nuovo schema dettagliato a 6 file.

import pandas as pd
import yaml
import uuid
from thefuzz import process, fuzz
import os
import logging

# --- CONFIGURAZIONE ---
logging.basicConfig(level=logging.INFO, format='%(asctime)s - [%(levelname)s] - %(message)s')
PATHS = {"sources": "data_sources", "exports": "data_exports", "schema": "docs/data_schema.yml"}

# --- FUNZIONI DI UTILITY ---
def find_header_row(file_path):
    """Identifica la riga dell'intestazione in un CSV."""
    try:
        with open(file_path, 'r', encoding='utf-8') as f:
            for i, line in enumerate(f):
                if any(k in line.lower() for k in ['cliente', 'codice', 'imponibile', 'data', 'registrato']):
                    return i
    except Exception: pass
    return 0

def standardize_columns(df):
    """Standardizza i nomi di colonna: minuscolo, trim, e rinomine specifiche."""
    df.columns = df.columns.str.strip().str.lower()
    rename_map = {
        'cliente_registrato': 'cliente', 'codice prodotto': 'codice', 'codice_prodotto': 'codice',
        'indirizzo cliente': 'indirizzo_cliente', 'e-mail': 'email', 'negozio on-line': 'negozio_online',
        'note adizionali': 'note_adizionali', 'abc_xyz_classif': 'abc_xyz_class',
        'rfm_segmentation': 'rfm_class', 'classe_crescita': 'crescita',
        'clv_classe': 'clv_class', 'segmento': 'segmento', 'driver_influenza_pca': 'driver_influenza_pca',
        'influenza_comportamentale_pca': 'influenza_comportamentale_pca',
        'product_similarity_segm': 'product_similarity_segm', 'client_similarity_segm': 'client_similarity_segm',
        'dbscan_7clusters': 'cluster', 'tipo_cliente': 'tipo_cliente',
        'email_comunicazione': 'email_comunicazione', 'azioni_agenti': 'azioni_agenti',
        # Nuove colonne per il file 04
        'id_contatto': 'id_contatto', 'sigla': 'sigla', 'cluster_m': 'cluster_m',
        'nome_mercato': 'nome_mercato', 'cluster_g': 'cluster_g', 
        'nome_geoagrafico': 'nome_geoagrafico', 'latitudine': 'latitudine',
        'longitudine': 'longitudine', 'superficie_kmq': 'superficie_kmq'
    }
    df.rename(columns=rename_map, inplace=True)
    return df

def clean_currency(series):
    """Pulisce e converte una colonna di valuta in numerico."""
    if pd.api.types.is_string_dtype(series):
        series = series.str.replace('EUR', '', regex=False).str.replace(',', '.', regex=False).str.strip()
    return pd.to_numeric(series, errors='coerce').fillna(0)

def normalize_text(series):
    """Normalizza una colonna testuale."""
    if pd.api.types.is_string_dtype(series):
        return series.str.strip().str.title()
    return series

def get_schema(schema_path, key):
    """Carica una sezione specifica del file di schema YAML."""
    try:
        with open(schema_path, 'r') as f: return yaml.safe_load(f).get(key)
    except Exception: return None

# --- CLASSE PRINCIPALE ETL ---
class NexusMDM:
    def __init__(self, paths):
        self.paths = paths
        self.data = {}
        self.master_records = {}

    def run_pipeline(self):
        """Esegue l'intera pipeline ETL in sequenza."""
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
        logging.info("--- FASE 1: Ingestione e Standardizzazione ---")
        files = {
            "sales_raw": "01_raw_sales_export.csv", 
            "segments": "02_crm_client_segments.csv",
            "sales_hist": "03_historical_sales.csv", 
            "clients_master": "04_master_client_anagraphics.csv",
            "products_master": "05_master_product_catalog.csv"
        }
        for key, filename in files.items():
            path = os.path.join(self.paths["sources"], filename)
            df = pd.read_csv(path, skiprows=find_header_row(path), sep=None, engine='python')
            self.data[key] = standardize_columns(df)
            logging.info(f"Caricato e standardizzato: {filename}")

        # Pulisce i due file di vendita separatamente
        for key in ["sales_raw", "sales_hist"]:
            df = self.data[key].copy()  # Crea una copia per modificarla
            if 'nome' in df.columns: 
                df['nome'] = df['nome'].str.replace(',', '.', regex=False)
            if 'cap' in df.columns: 
                df['cap'] = df['cap'].astype(str).str.zfill(5)
            for col in ['imponibile', 'iva', 'quantita', 'clv']:
                if col in df.columns: 
                    df[col] = clean_currency(df[col])
            if 'cliente' in df.columns:
                df['cliente'] = normalize_text(df['cliente'])
            if 'data' in df.columns:
                df['data'] = pd.to_datetime(df['data'], errors='coerce', dayfirst=True)
            
            self.data[key] = df  # ✅ ASSEGNA ESPLICITAMENTE il DataFrame MODIFICATO
        
    def fase_2_customer_mdm(self):
        logging.info("--- FASE 2: Consolidamento Clienti (Logica MDM Robusta) ---")
        
        # 1. Estrai TUTTI i nomi di clienti unici da TUTTE le fonti
        sales_full = pd.concat([self.data['sales_raw'], self.data['sales_hist']], ignore_index=True)
        clients_from_sales = sales_full[['cliente']].copy().drop_duplicates()
        clients_from_anagraphics = self.data['clients_master'][['cliente']].copy().drop_duplicates()
        
        all_clients_df = pd.concat([clients_from_sales, clients_from_anagraphics], ignore_index=True).drop_duplicates()
        all_clients_list = all_clients_df['cliente'].dropna().unique()

        # 2. Applica Fuzzy Matching e assegna un UUID univoco a questa lista pulita
        client_map = {}
        for client in all_clients_list:
            match = process.extractOne(client, client_map.keys(), scorer=fuzz.token_set_ratio, score_cutoff=90)
            client_map[client] = client_map[match[0]] if match else f"cust_{uuid.uuid4()}"
        
        # 3. Crea la Tabella delle Dimensioni Cliente (la nostra "master_df")
        master_df = pd.DataFrame(client_map.items(), columns=['cliente', 'customer_uuid'])

        # 4. ARRICCHISCI la Dimensione Cliente usando LEFT JOIN sicuri
        
        # 4a. Aggiungi date primo/ultimo ordine (fatto su dati aggregati, quindi sicuro)
        sales_dates = sales_full.groupby('cliente')['data'].agg(['min', 'max']).rename(columns={'min': 'data_primo_ordine', 'max': 'data_ultimo_ordine'})
        master_df = pd.merge(master_df, sales_dates, on='cliente', how='left')

        # 4b. Aggiungi dati anagrafici COMPLETI (prima de-duplico, poi faccio il join)
        # Seleziona TUTTE le colonne dal file anagrafico master, non solo un subset
        anagraphics_clean = self.data['clients_master'].drop_duplicates(subset=['cliente'], keep='first')
        
        # Rinomina le colonne per matchare lo schema YAML
        column_rename_map = {
            'id_contatto': 'ID_Contatto',
            'indirizzo cliente': 'indirizzo',
            'comune': 'citta',
            'cap': 'cap',
            'sigla': 'provincia',
            'regione': 'regione',
            'cluster_m': 'Cluster_M',
            'nome_mercato': 'Nome_Mercato',
            'cluster_g': 'Cluster_G',
            'nome_geoagrafico': 'Nome_Geoagrafico',
            'latitudine': 'Latitudine',
            'longitudine': 'Longitudine',
            'superficie_kmq': 'Superficie_kmq'
        }
        
        # Applica il renaming delle colonne
        anagraphics_clean = anagraphics_clean.rename(columns=column_rename_map)
        
        # Unisci TUTTE le colonne anagrafiche
        master_df = pd.merge(master_df, anagraphics_clean, on='cliente', how='left')
        
        # 4c. Aggiungi dati di segmentazione (prima de-duplico, poi faccio il join)
        if 'segments' in self.data and 'id_contatto' in self.data['segments'].columns:
            segments_clean = self.data['segments'].drop_duplicates(subset=['id_contatto'], keep='first')
            
            # Rinomina le colonne di segmentazione per matchare lo schema
            segments_rename_map = {
                'abc_xyz_class': 'ABC_XYZ_Class',
                'rfm_class': 'RFM_Class',
                'crescita': 'Crescita',
                'clv_class': 'CLV_Classe',
                'segmento': 'Segmento',
                'driver_influenza_pca': 'Driver_Influenza_PCA',
                'influenza_comportamentale_pca': 'Influenza_Comportamentale_PCA',
                'product_similarity_segm': 'Product_Similarity_Segm',
                'client_similarity_segm': 'Client_Similarity_Segm',
                'cluster': 'Cluster',
                'tipo_cliente': 'Tipo_Cliente',
                'email_comunicazione': 'Email_Comunicazione',
                'azioni_agenti': 'Azioni_Agenti'
            }
            
            segments_clean = segments_clean.rename(columns=segments_rename_map)
            
            if 'ID_Contatto' in master_df.columns:
                master_df = pd.merge(master_df, segments_clean, on='ID_Contatto', how='left', suffixes=('', '_segment'))

        # 5. Salva la Dimensione Cliente finale e pulita
        self.master_records['customers'] = master_df
        logging.info(f"Creata anagrafica MASTER finale con {len(master_df)} clienti unici e {len(master_df.columns)} colonne.")
        
    def fase_3_product_mdm(self):
        """
        Consolidamento Prodotti: Il catalogo master è la fonte primaria.
        Genera product_uuid basati sul 'Codice_Attualizzato' del catalogo.
        """
        logging.info("--- FASE 3: Consolidamento Prodotti (MDM Corretto) ---")
        
        # 1. PARTI dal CATALOGO MASTER (fonte primaria della verità)
        products_master = self.data['products_master'].copy()
        
        # 2. Crea una mappa codice -> product_uuid USANDO IL CATALOGO
        # La chiave principale è 'Codice_Attualizzato' se esiste, altrimenti 'codice'
        if 'codice_attualizzato' in products_master.columns:
            # Usa 'Codice_Attualizzato' come identificatore univoco e product_uuid
            products_master['product_uuid'] = products_master['codice_attualizzato']
            # Per i codici senza 'Codice_Attualizzato', usa il 'codice' normale
            products_master['product_uuid'] = products_master['product_uuid'].fillna(products_master['codice'])
        else:
            # Se non c'è 'Codice_Attualizzato', usa semplicemente 'codice'
            products_master['product_uuid'] = products_master['codice']
        
        # 3. Aggiungi il prezzo_unitario dal file delle vendite raw (la tua ottima idea)
        logging.info("Recupero del prezzo unitario medio dalle vendite...")
        
        # Calcola il prezzo medio per ogni codice prodotto dalle vendite attuali
        if 'imponibile' in self.data['sales_raw'].columns and 'quantita' in self.data['sales_raw'].columns:
            # Filtra solo le righe che sono vendite (imponibile > 0) e con quantità > 0
            sales_for_price = self.data['sales_raw'][
                (self.data['sales_raw']['imponibile'] > 0) & 
                (self.data['sales_raw']['quantita'] > 0)
            ].copy()
            
            # Calcola il prezzo unitario: imponibile / quantità
            sales_for_price['prezzo_unitario_calc'] = sales_for_price['imponibile'] / sales_for_price['quantita']
            
            # Calcola la media del prezzo unitario per ogni codice
            avg_prices = sales_for_price.groupby('codice')['prezzo_unitario_calc'].mean().reset_index()
            avg_prices.rename(columns={'prezzo_unitario_calc': 'prezzo_unitario'}, inplace=True)
            
            # Unisci i prezzi medi al catalogo master
            products_master = pd.merge(products_master, avg_prices, on='codice', how='left')
            logging.info(f"Prezzi unitari calcolati per {len(avg_prices)} prodotti.")
        else:
            logging.warning("Impossibile calcolare i prezzi unitari: colonne mancanti")
            products_master['prezzo_unitario'] = None

        # 4. Mantieni solo le colonne rilevanti per il catalogo finale
        final_columns = ['product_uuid', 'codice', 'nome_prodotto', 'categoria', 'classe_prodotto', 'prezzo_unitario', 'note_adizionali']
        # Seleziona solo le colonne che effettivamente esistono nel DataFrame
        available_columns = [col for col in final_columns if col in products_master.columns]
        
        self.master_records['products'] = products_master[available_columns]
        logging.info(f"Catalogo prodotti MASTER creato con {len(products_master)} prodotti.")

    def fase_4_back_propagation(self):
        logging.info("--- FASE 4: Back-Propagation (Arricchimento Dati) ---")
        customers = self.master_records['customers'].copy()
        products = self.master_records['products'].copy()

        for key in ["sales_raw", "sales_hist"]:
            df = self.data[key]
            # Merge con clienti
            df = pd.merge(df, customers[['cliente', 'customer_uuid']], on='cliente', how='left')
            # Merge con prodotti - USA product_uuid DAL CATALOGO
            df = pd.merge(df, products[['codice', 'product_uuid', 'nome_prodotto', 'categoria', 'classe_prodotto', 'prezzo_unitario', 'note_adizionali']], 
                        on='codice', how='left', suffixes=('', '_prod'))
            self.data[f'{key}_enriched'] = df

    def fase_5_feature_engineering(self):
        logging.info("--- FASE 5: Feature Engineering (Definitiva e Completa) ---")
        
        for key in ["sales_raw_enriched", "sales_hist_enriched"]:
            df = self.data[key]
            
            # Controlla che la colonna 'data' esista e non sia vuota
            if 'data' in df.columns and not df['data'].isnull().all():
                
                # --- FEATURE RICHIESTE ---
                # 1. Giorno dell'anno (da 1 a 366)
                df['giorno_anno'] = df['data'].dt.dayofyear
                
                # 2. Settimana del mese (da 1 a 5)
                # Calcolata come il numero di blocchi da 7 giorni dall'inizio del mese
                df['settimana_mese'] = (df['data'].dt.day - 1) // 7 + 1
                
                # 3. Semestre dell'anno (1 o 2)
                df['semestre'] = (df['data'].dt.month - 1) // 6 + 1
                
                # --- FEATURE PRECEDENTI (per completezza) ---
                df['anno'] = df['data'].dt.year
                df['mese'] = df['data'].dt.month
                df['settimana_anno'] = df['data'].dt.isocalendar().week
                df['giorno_settimana'] = df['data'].dt.day_name()
                df['trimestre'] = df['data'].dt.quarter
                
                logging.info(f"Create feature temporali complete per '{key}'.")
            else:
                logging.warning(f"Colonna 'data' non presente o vuota in '{key}'. Salto il feature engineering.")
            
    def fase_6_segregate_data(self):
        """
        Segrega il DataFrame delle vendite arricchite in:
        1. DF_VENDITE_NETTE: Solo righe dei prodotti venduti, senza voci di imposta/spedizione.
        2. DF_VENDITE_IMPOSTE: Solo le righe delle imposte, contributi e spese.
        """
        logging.info("--- FASE 6: Segregazione Voci di Vendita ---")
        logging.info("Obiettivo: Separare i prodotti venduti dalle voci di imposta e spesa.")

        # Recupera il DataFrame principale completamente arricchito
        df_enriched = self.data["sales_raw_enriched"].copy()

        # Criterio per identificare le voci di imposta/spedizione (NON prodotti)
        # Cerca le parole chiave nella colonna 'codice' o 'nome'
        keyword_pattern = r'IMPOSTA|CONTRIBUTO|SPESE DI SPEDIZ|SPEDIZIONE|GESTIONE CONTRASSEGNO|ADM'
        # 'na=False' ignora i valori nulli, 'case=False' rende la ricerca case-insensitive
        is_tax_or_shipping = (
            df_enriched['codice'].str.contains(keyword_pattern, na=False, case=False, regex=True) |
            df_enriched['nome'].str.contains(keyword_pattern, na=False, case=False, regex=True)
        )

        logging.info(f"Trovate {is_tax_or_shipping.sum()} voci di imposta/spedizione su {len(df_enriched)} righe totali.")

        # Crea il DataFrame delle IMPOSTE/SPESE (contiene TUTTE le colonne, incluso 'iva')
        self.data['df_vendite_imposte'] = df_enriched[is_tax_or_shipping].copy()
        logging.info(f"Creato DF_VENDITE_IMPOSTE con {len(self.data['df_vendite_imposte'])} righe.")

        # Crea il DataFrame delle VENDITE NETTE (escludi le voci di imposta/spedizione)
        # Questo è il report pulito dei soli prodotti venduti
        df_vendite_nette = df_enriched[~is_tax_or_shipping].copy()
        
        # **RIMOZIONE della colonna 'iva' dal report delle vendite nette**
        # Se la colonna esiste, viene eliminata.
        if 'iva' in df_vendite_nette.columns:
            df_vendite_nette = df_vendite_nette.drop(columns=['iva'])
            logging.info("Colonna 'iva' rimossa dal DF_VENDITE_NETTE.")
        
        self.data['df_vendite_nette'] = df_vendite_nette
        logging.info(f"Creato DF_VENDITE_NETTE con {len(self.data['df_vendite_nette'])} righe.")

        # Gestione delle vendite storiche (non ha la colonna 'imponibile', quindi non ha queste voci)
        # Semplicemente le rinominiamo per coerenza con lo schema.
        self.data['df_vendite_old'] = self.data["sales_hist_enriched"].copy()
        logging.info(f"Vendite storiche (DF_VENDITE_OLD) caricate: {len(self.data['df_vendite_old'])} righe.")
            
    def fase_7_apply_final_schema(self):
        logging.info("--- FASE 7: Applicazione Schema e Salvataggio ---")
        os.makedirs(self.paths["exports"], exist_ok=True)

        # ✅ 1. CORREGGI la definizione dell'admin report. Deve essere l'unione dei dati arricchiti.
        # Crea il report completo amministrativo (TUTTE le voci della fattura)
        df_admin_complete = pd.concat([
            self.data.get('df_vendite_nette'),
            self.data.get('df_vendite_imposte')
        ], ignore_index=True)

        outputs = {
            "golden_record": self.data.get('df_vendite_nette'),
            "golden_old_record": self.data.get('df_vendite_old'),
            "cost_archive": self.data.get('df_vendite_imposte'), # Nome corretto
            "admin_complete_report": df_admin_complete, # ✅ DataFrame corretto
            "master_customer_anagraphics": self.master_records.get('customers'),
            "master_product_anagraphics": self.master_records.get('products')
        }

        for key, df in outputs.items():
            if df is None or df.empty:
                logging.warning(f"DataFrame per '{key}' non trovato o vuoto. Salto.")
                continue

            schema = get_schema(self.paths["schema"], key)
            if not schema:
                logging.warning(f"Salto '{key}' - schema non trovato.")
                continue

            filename = schema.get("file_name")
            expected_columns = [c['name'] for c in schema.get("columns", [])]

            # ✅ 2. CREA un nuovo DataFrame che rispetti lo SCHEMA
            df_final = pd.DataFrame(columns=expected_columns)

            # ✅ 3. POPOLA il nuovo DataFrame, colonna per colonna
            for col in expected_columns:
                if col in df.columns:
                    # Copia i dati se la colonna esiste
                    df_final[col] = df[col]
                else:
                    # ✅ 4. GESTISCI le COLONNE MANCANTI in modo ESPLICITO
                    logging.warning(f"Colonna '{col}' non trovata in '{key}'. Verrà inizializzata come vuota.")
                    df_final[col] = None  # o pd.NA o valore predefinito appropriato
    
            # ✅ 5. CONVERTI i tipi di dato secondo lo schema
            type_conversion_map = {
                'Latitudine': 'float', 'Longitudine': 'float', 'Superficie_kmq': 'float',
                'CLV': 'float', 'imponibile': 'float', 'iva': 'float', 'prezzo_unitario': 'float',
                'quantita': 'int', 'anno': 'int', 'mese': 'int', 'trimestre': 'int',
                'semestre': 'int', 'settimana_anno': 'int', 'settimana_mese': 'int', 
                'giorno_anno': 'int', 'data': 'datetime', 'data_primo_ordine': 'datetime',
                'data_ultimo_ordine': 'datetime'
            }
            
            for col in df_final.columns:
                if col in type_conversion_map:
                    try:
                        if type_conversion_map[col] == 'float':
                            df_final[col] = pd.to_numeric(df_final[col], errors='coerce')
                        elif type_conversion_map[col] == 'int':
                            df_final[col] = pd.to_numeric(df_final[col], errors='coerce').fillna(0).astype(int)
                        elif type_conversion_map[col] == 'datetime':
                            df_final[col] = pd.to_datetime(df_final[col], errors='coerce')
                    except Exception as e:
                        logging.warning(f"Errore nella conversione della colonna {col}: {e}")

            # ✅ 6. SALVA il DataFrame finale, che ha ora ESATTAMENTE le colonne giuste
            output_path = os.path.join(self.paths["exports"], filename)
            df_final.to_csv(output_path, index=False, encoding='utf-8-sig')

            # ✅ 7. LOG chiaro e informativo
            missing_cols = set(expected_columns) - set(df.columns)
            if missing_cols:
                logging.warning(f"File '{filename}' salvato. ATTENZIONE: {len(missing_cols)} colonne mancanti sono state inizializzate come vuote: {missing_cols}")
            else:
                logging.info(f"File '{filename}' salvato correttamente con tutte le {len(expected_columns)} colonne previste.")

def main():
    NexusMDM(PATHS).run_pipeline()

if __name__ == "__main__":
    main()