import pandas as pd
import os
from sqlalchemy import create_engine, text

print("RECOVERY NULL UUID - Analisi e Fix")

df = pd.read_csv('/app/data_exports/DF_VENDITE_RECENTI_CLEANED.csv', sep=';', low_memory=False)
df_original = pd.read_csv('/app/data_exports/DF_VENDITE_RECENTI.csv', sep=';', low_memory=False)

# Identifica record con UUID validi
valid_records = df.dropna(subset=['customer_uuid', 'product_uuid'])
print(f"Records validi per import: {len(valid_records)}")

database_url = os.getenv('DATABASE_URL')
engine = create_engine(database_url)

# Import solo record validi
fact_columns = [
    'customer_uuid', 'product_uuid', 'data', 'quantita', 'imponibile', 
    'periodo_dato', 'anno', 'mese', 'trimestre', 'semestre', 
    'settimana_anno', 'settimana_mese', 'giorno_anno',
    'quantita_log', 'imponibile_log', 'original_quantita', 'original_imponibile',
    'high_volume_order', 'high_value_order', 'premium_customer_order',
    'original_quantita_log', 'original_imponibile_log'
]

existing_cols = [col for col in fact_columns if col in valid_records.columns]
df_clean = valid_records[existing_cols].replace({pd.NA: None})

# Pulisci tabella e re-import
with engine.connect() as connection:
    connection.execute(text("DELETE FROM fact_sales_bi"))
    connection.commit()

df_clean.to_sql('fact_sales_bi', engine, if_exists='append', index=False)

with engine.connect() as connection:
    result = connection.execute(text("SELECT COUNT(*) FROM fact_sales_bi")).fetchone()
    print(f"Records importati: {result[0]}")
