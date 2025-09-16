import pandas as pd
import os
from sqlalchemy import create_engine, text
import numpy as np

print("Import Clienti con mapping colonne corretto...")

database_url = os.getenv('DATABASE_URL')
engine = create_engine(database_url)

# Carica CSV completo
df = pd.read_csv('/app/data_exports/MASTER_ANAGRAFICA_CLIENTI.csv', sep=';')
print(f"Clienti originali: {len(df)}")

# MAPPING COLONNE CSV → Database
column_mapping = {
    'customer_uuid': 'customer_uuid',           # OK
    'cliente_norm': 'cliente',                  # RINOMINA
    'cap_norm': 'cap',                         # RINOMINA
    'citta': 'citta',                          # OK
    'provincia': 'provincia',                   # OK
    'regione': 'regione',                      # OK
    'email': 'email',                          # OK
    'telefono': 'telefono',                    # OK
    'tipo_cliente': 'tipo_cliente',            # OK
    'data_prima_transazione': 'data_primo_ordine',     # RINOMINA
    'data_ultima_transazione': 'data_ultimo_ordine'    # RINOMINA
}

# Seleziona e rinomina colonne per database
df_mapped = df[list(column_mapping.keys())].rename(columns=column_mapping)
print(f"Colonne mappate: {list(df_mapped.columns)}")

# Gestione valori NULL e conversioni
df_mapped = df_mapped.replace({np.nan: None})

# Conversione date da string a date (se necessario)
date_columns = ['data_primo_ordine', 'data_ultimo_ordine']
for col in date_columns:
    if col in df_mapped.columns:
        df_mapped[col] = pd.to_datetime(df_mapped[col], errors='coerce').dt.date

print(f"Records da importare: {len(df_mapped)}")

# Import nel database
df_mapped.to_sql('dim_customer_bi', engine, if_exists='append', index=False)

# Verifica import
with engine.connect() as connection:
    result = connection.execute(text("SELECT COUNT(*) FROM dim_customer_bi")).fetchone()
    print(f"SUCCESS: {result[0]} clienti importati")
