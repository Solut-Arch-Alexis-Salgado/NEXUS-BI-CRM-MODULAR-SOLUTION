import pandas as pd
import os
from sqlalchemy import create_engine, text
import numpy as np

database_url = os.getenv('DATABASE_URL')
engine = create_engine(database_url)

with engine.connect() as connection:
    connection.execute(text("DELETE FROM fact_sales_bi"))
    connection.commit()

df = pd.read_csv('/app/data_exports/DF_VENDITE_RECENTI_CLEANED.csv', sep=';')
fact_columns = ['customer_uuid', 'product_uuid', 'data', 'quantita', 'imponibile', 
               'periodo_dato', 'anno', 'mese', 'trimestre', 'semestre', 
               'settimana_anno', 'settimana_mese', 'giorno_anno',
               'quantita_log', 'imponibile_log', 'original_quantita', 'original_imponibile',
               'high_volume_order', 'high_value_order', 'premium_customer_order',
               'original_quantita_log', 'original_imponibile_log']

existing_cols = [col for col in fact_columns if col in df.columns]
df_fact = df[existing_cols].replace({np.nan: None})
df_fact.to_sql('fact_sales_bi', engine, if_exists='append', index=False)
print(f"✅ {len(df_fact)} vendite importate")
