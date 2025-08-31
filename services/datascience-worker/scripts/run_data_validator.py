# services/datascience-worker/scripts/run_data_validator.py

import yaml
import pandas as pd
import logging
import os
import matplotlib.pyplot as plt
import seaborn as sns
from scipy.stats import shapiro, skew, kurtosis

# --- Configurazione ---
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
EXPORT_PATH_INTERNAL = "/app/data_exports"
SCHEMA_PATH_INTERNAL = "/app/docs/data_schema.yml" # Assumendo che docs sia montato

def load_schema(path):
    """Carica il file di schema YAML."""
    try:
        with open(path, 'r') as f:
            return yaml.safe_load(f)
    except FileNotFoundError:
        logging.error(f"❌ ERRORE CRITICO: File di schema non trovato in '{path}'.")
        return None

def validate_and_analyze(schema_info):
    """
    Esegue la validazione e l'analisi VAP per un dato definito nello schema.
    """
    file_name = schema_info['file_name']
    file_path = os.path.join(EXPORT_PATH_INTERNAL, file_name)

    logging.info(f"\n===== INIZIO VALIDAZIONE PER: {file_name} =====")

    try:
        df = pd.read_csv(file_path)
    except FileNotFoundError:
        logging.error(f"File '{file_name}' non trovato. Eseguire prima l'ETL."); return

    # 1. Validazione Strutturale
    logging.info("Step 1: Validazione Strutturale (confronto con lo schema)...")
    schema_columns = {col['name'] for col in schema_info['columns']}
    df_columns = set(df.columns)

    if schema_columns == df_columns:
        logging.info("✅ OK: Le colonne corrispondono allo schema definito.")
    else:
        logging.warning("⚠️ ATTENZIONE: Le colonne non corrispondono allo schema.")
        logging.warning(f"  - Colonne mancanti nel file: {schema_columns - df_columns}")
        logging.warning(f"  - Colonne extra nel file: {df_columns - schema_columns}")

    # 2. Analisi Univariata (VAP) per colonne numeriche
    logging.info("Step 2: Analisi Univariata (VAP)...")
    numeric_schema_cols = [col['name'] for col in schema_info['columns'] if col['dtype'] in ['integer', 'float']]

    for col_name in numeric_schema_cols:
        if col_name in df.columns:
            data = df[col_name].dropna()
            if len(data) < 3: continue

            # Calcoli Statistici
            mean_val, median_val, std_val = data.mean(), data.median(), data.std()
            skewness, kurt_val = skew(data), kurtosis(data)

            print("\n" + "-"*40)
            print(f"  Analisi per '{col_name}' in '{file_name}'")
            print(f"  - Media: {mean_val:.2f}, Mediana: {median_val:.2f}, Dev. Std: {std_val:.2f}")
            print(f"  - Asimmetria (Skewness): {skewness:.2f}")

            # Visualizzazione
            plt.figure(figsize=(12, 4))
            plt.subplot(1, 2, 1); sns.histplot(data, kde=True); plt.title(f'Distribuzione di {col_name}')
            plt.subplot(1, 2, 2); sns.boxplot(x=data); plt.title(f'Boxplot di {col_name}')
            plot_path = os.path.join(EXPORT_PATH_INTERNAL, f"VAP_{file_name.split('.')[0]}_{col_name}.png")
            plt.savefig(plot_path); plt.close()
            logging.info(f"  -> Grafico salvato in: {os.path.basename(plot_path)}")

def main():
    """
    Orchestra la validazione per tutti i data model definiti nello schema.
    """
    logging.info("🚀 Avvio Validatore di Dati Guidato da Schema (VAP).")
    schema = load_schema(SCHEMA_PATH_INTERNAL)

    if schema:
        for key, schema_info in schema.items():
            validate_and_analyze(schema_info)
        logging.info("🏁 Validazione e Analisi completate.")

if __name__ == "__main__":
    main()