import pandas as pd
import os
from sqlalchemy import create_engine, text
import numpy as np

print("Import Prodotti con deduplicazione intelligente...")

database_url = os.getenv('DATABASE_URL')
engine = create_engine(database_url)

# Carica CSV
df = pd.read_csv('/app/data_exports/DF_ARCHITETTURA_IBRIDA_PRODOTTI.csv', sep=';')
print(f"Righe originali: {len(df)}")

# STRATEGIA DEDUPLICAZIONE: Mantieni record più completo per ogni UUID
print("Applicando deduplicazione intelligente...")

# Per ogni UUID duplicato, mantieni quello con più informazioni
df_deduplicated = df.loc[df.groupby('product_uuid')['freq'].idxmax()].copy()
duplicati_rimossi = len(df) - len(df_deduplicated)

print(f"UUID unici dopo dedup: {len(df_deduplicated)}")
print(f"Duplicati rimossi: {duplicati_rimossi}")

# Salva report duplicati per reference
duplicati = df[df.duplicated(subset=['product_uuid'], keep=False)].sort_values('product_uuid')
duplicati.to_csv('/app/data_exports/DUPLICATI_UUID_REPORT.csv', sep=';', index=False)
print(f"Report duplicati salvato: DUPLICATI_UUID_REPORT.csv")

# Import nel database
df_clean = df_deduplicated.replace({np.nan: None})
df_clean.to_sql('dim_product_bi', engine, if_exists='append', index=False)

# Verifica
with engine.connect() as connection:
    result = connection.execute(text("SELECT COUNT(*) FROM dim_product_bi")).fetchone()
    print(f"SUCCESSO: {result[0]} prodotti unici importati")

# Statistiche finali
print(f"Riduzione dataset: {duplicati_rimossi/len(df)*100:.1f}%")
print("Deduplicazione completata - database pulito")
