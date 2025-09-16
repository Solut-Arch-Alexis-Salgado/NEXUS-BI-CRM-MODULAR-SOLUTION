import pandas as pd
import os
from sqlalchemy import create_engine, text
import numpy as np

database_url = os.getenv('DATABASE_URL')
engine = create_engine(database_url)

df = pd.read_csv('/app/data_exports/DF_VENDITE_RECENTI_CLEANED.csv', sep=';', low_memory=False)
print(f"Vendite da importare: {len(df)}")

fact_columns = [
    'customer_uuid', 'product_uuid', 'data', 'quantita', 'imponibile', 
    'periodo_dato', 'anno', 'mese', 'trimestre', 'semestre', 
    'settimana_anno', 'settimana_mese', 'giorno_anno',
    'quantita_log', 'imponibile_log', 'original_quantita', 'original_imponibile',
    'high_volume_order', 'high_value_order', 'premium_customer_order',
    'original_quantita_log', 'original_imponibile_log'
]

existing_cols = [col for col in fact_columns if col in df.columns]
df_fact = df[existing_cols].replace({np.nan: None})

# Filtra record con UUID validi
df_fact = df_fact.dropna(subset=['product_uuid', 'customer_uuid'])

df_fact.to_sql('fact_sales_bi', engine, if_exists='append', index=False)

with engine.connect() as connection:
    result = connection.execute(text("SELECT COUNT(*) FROM fact_sales_bi")).fetchone()
    print(f"SUCCESS: {result[0]} vendite importate")
