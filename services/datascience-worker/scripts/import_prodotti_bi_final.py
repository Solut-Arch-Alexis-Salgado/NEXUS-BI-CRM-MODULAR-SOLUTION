import pandas as pd
import os
from sqlalchemy import create_engine, text
import numpy as np

print("Import Prodotti - Fix NaN handling...")

database_url = os.getenv('DATABASE_URL')
engine = create_engine(database_url)

df = pd.read_csv('/app/data_exports/DF_ARCHITETTURA_IBRIDA_PRODOTTI.csv', sep=';')
print(f"Righe originali: {len(df)}")

# GESTIONE NaN: Sostituisci NaN in freq con 0
df['freq'] = df['freq'].fillna(0)
print(f"NaN in freq risolti")

# DEDUPLICAZIONE: Mantieni record con freq più alta per UUID
# Se freq uguale, mantieni il primo
df_sorted = df.sort_values(['product_uuid', 'freq'], ascending=[True, False])
df_deduplicated = df_sorted.drop_duplicates(subset=['product_uuid'], keep='first')

duplicati_rimossi = len(df) - len(df_deduplicated)
print(f"Records finali: {len(df_deduplicated)}")
print(f"Duplicati rimossi: {duplicati_rimossi}")

# Salva report duplicati
duplicati = df[df.duplicated(subset=['product_uuid'], keep=False)].sort_values('product_uuid')
if len(duplicati) > 0:
    duplicati.to_csv('/app/data_exports/DUPLICATI_UUID_REPORT.csv', sep=';', index=False)
    print("Report duplicati salvato")

# Import database
df_clean = df_deduplicated.replace({np.nan: None})
df_clean.to_sql('dim_product_bi', engine, if_exists='append', index=False)

with engine.connect() as connection:
    result = connection.execute(text("SELECT COUNT(*) FROM dim_product_bi")).fetchone()
    print(f"SUCCESS: {result[0]} prodotti importati")
