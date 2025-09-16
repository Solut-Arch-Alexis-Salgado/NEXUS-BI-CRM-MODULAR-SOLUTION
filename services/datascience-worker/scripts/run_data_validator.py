# services/datascience-worker/scripts/run_data_validator.py
# Versione 3.1 - Fix CSV parsing con auto-detect separatore

import yaml
import pandas as pd
import logging
import os
import matplotlib.pyplot as plt
import seaborn as sns
from scipy.stats import skew, kurtosis

# --- Configurazione ---
logging.basicConfig(level=logging.INFO, format='%(asctime)s - [%(levelname)s] - %(message)s')

EXPORT_PATH_INTERNAL = "/app/data_exports"
SCHEMA_PATH_INTERNAL = "/app/docs/data_schema.yml"
VAP_OUTPUT_PATH = os.path.join(EXPORT_PATH_INTERNAL, "VAP_analysis")

def load_schema(path):
    """Carica il file di schema YAML."""
    try:
        with open(path, 'r') as f:
            return yaml.safe_load(f)
    except FileNotFoundError:
        logging.error(f"⚠ ERRORE CRITICO: File di schema non trovato in '{path}'.")
        return None

def smart_csv_load(file_path):
    """Carica CSV con auto-detect del separatore."""
    separators = [';', ',', '\t']
    
    for sep in separators:
        try:
            df = pd.read_csv(file_path, sep=sep, nrows=10)
            if len(df.columns) > 5:  # Se ha più di 5 colonne, probabilmente è corretto
                logging.info(f"  📊 Separatore rilevato: '{sep}' - {len(df.columns)} colonne")
                return pd.read_csv(file_path, sep=sep)
        except Exception as e:
            continue
    
    # Fallback su separatore standard
    logging.warning(f"  ⚠ Fallback su separatore standard ','")
    return pd.read_csv(file_path, sep=',')

def validate_and_analyze(schema_info, key):
    """
    Esegue la validazione e l'analisi VAP per un dato definito nello schema.
    Restituisce una lista di dizionari con i risultati statistici.
    """
    file_name = schema_info['file_name']
    file_path = os.path.join(EXPORT_PATH_INTERNAL, file_name)
    
    statistical_results = []

    logging.info(f"\n===== INIZIO VALIDAZIONE PER: {file_name} =====")

    try:
        df = smart_csv_load(file_path)
        logging.info(f"  ✅ CSV caricato: {len(df)} righe, {len(df.columns)} colonne")
    except FileNotFoundError:
        logging.error(f"File '{file_name}' non trovato. Eseguire prima l'ETL.")
        return None
    except Exception as e:
        logging.error(f"Errore caricamento CSV: {str(e)}")
        return None

    logging.info("Step 1: Analisi Univariata (VAP Fase 1)...")
    numeric_schema_cols = [col['name'] for col in schema_info['columns'] if col['dtype'] in ['integer', 'float']]

    for col_name in numeric_schema_cols:
        if col_name in df.columns:
            data = df[col_name].dropna()
            if len(data) < 3: 
                logging.warning(f"  ⚠ Colonna '{col_name}': dati insufficienti ({len(data)} valori)")
                continue

            try:
                mean_val, median_val, std_val = data.mean(), data.median(), data.std()
                skewness, kurt_val = skew(data), kurtosis(data)
                min_val, max_val = data.min(), data.max()

                statistical_results.append({
                    'file': file_name, 'colonna': col_name, 'media': mean_val,
                    'mediana': median_val, 'dev_std': std_val, 'asimmetria': skewness,
                    'curtosi': kurt_val, 'min': min_val, 'max': max_val
                })
                
                plt.figure(figsize=(12, 4))
                plt.subplot(1, 2, 1); sns.histplot(data, kde=True); plt.title(f'Distribuzione di {col_name}')
                plt.subplot(1, 2, 2); sns.boxplot(x=data); plt.title(f'Boxplot di {col_name}')
                
                plot_path = os.path.join(VAP_OUTPUT_PATH, f"VAP_Univariata_{key}_{col_name}.png")
                plt.savefig(plot_path); plt.close()
                logging.info(f"  -> Grafico per '{col_name}' salvato in VAP_analysis/")
            except Exception as e:
                logging.error(f"  ❌ Errore analisi '{col_name}': {str(e)}")
        else:
            logging.warning(f"  ⚠ Colonna '{col_name}' non trovata nel CSV")

    # Analisi bivariata solo per file con molte colonne numeriche
    if len(numeric_schema_cols) > 3 and key == 'master_prodotti_fallback':
        logging.info("Step 2: Analisi Bivariata (VAP Fase 2) per Master Prodotti...")
        try:
            numeric_df = df[[col for col in numeric_schema_cols if col in df.columns]]
            if len(numeric_df.columns) > 1:
                corr_matrix = numeric_df.corr(method='spearman')
                plt.figure(figsize=(10, 8))
                sns.heatmap(corr_matrix, annot=True, fmt=".2f", cmap='coolwarm', linewidths=.5)
                plt.title(f'Matrice di Correlazione (Spearman) per {file_name}')
                plt.xticks(rotation=45, ha='right'); plt.yticks(rotation=0)
                plt.tight_layout()
                
                plot_path = os.path.join(VAP_OUTPUT_PATH, f"VAP_Bivariata_{key}_CorrelationMatrix.png")
                plt.savefig(plot_path); plt.close()
                logging.info(f"  -> Heatmap di correlazione salvata in VAP_analysis/")
        except Exception as e:
            logging.error(f"  ❌ Errore analisi bivariata: {str(e)}")

    return statistical_results

def main():
    """Orchestra la validazione per i file principali."""
    logging.info("🚀 Avvio Validatore di Dati Guidato da Schema (VAP) - v3.1")
    schema = load_schema(SCHEMA_PATH_INTERNAL)
    
    os.makedirs(VAP_OUTPUT_PATH, exist_ok=True)
    all_stats = []

    if schema:
        files_to_analyze = ['vendite_recenti_products_only', 'master_prodotti_fallback']
        for key in files_to_analyze:
            if key in schema:
                logging.info(f"🔍 Processando: {key}")
                results = validate_and_analyze(schema[key], key)
                if results:
                    all_stats.extend(results)
            else:
                logging.warning(f"La chiave '{key}' non è stata trovata nello schema.")

        if all_stats:
            stats_df = pd.DataFrame(all_stats)
            stats_path = os.path.join(VAP_OUTPUT_PATH, "VAP_statistical_summary.csv")
            stats_df.to_csv(stats_path, index=False)
            logging.info(f"\n📊 Sommario statistico salvato con successo in: {os.path.basename(stats_path)}")
        else:
            logging.warning("⚠ Nessun dato statistico generato")

        logging.info("✅ Validazione e Analisi completate.")
    else:
        logging.error("❌ Impossibile caricare lo schema")

if __name__ == "__main__":
    main()