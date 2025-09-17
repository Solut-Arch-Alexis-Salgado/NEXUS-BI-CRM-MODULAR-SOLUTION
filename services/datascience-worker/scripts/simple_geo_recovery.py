import pandas as pd
from sqlalchemy import create_engine, text
import os

def convert_italian_decimal(value):
    if pd.isna(value):
        return None
    return float(str(value).replace(',', '.')) if isinstance(value, str) else float(value)

database_url = os.getenv('DATABASE_URL')
engine = create_engine(database_url)

# Clienti DB senza coordinate
no_geo_clients = pd.read_sql("SELECT customer_uuid FROM dim_customer_bi WHERE latitudine IS NULL", engine)
print(f"Clienti da geo-codificare: {len(no_geo_clients)}")

# Master con cap_norm
master = pd.read_csv('/app/data_exports/MASTER_ANAGRAFICA_CLIENTI.csv', sep=';')

# File 04 con coordinate (fix formato italiano)
file04 = pd.read_csv('/app/data_sources/04_master_client_anagraphics.csv')
for col in ['Latitudine', 'Longitudine', 'Superficie_kmq', 'Cluster_M', 'Cluster_G']:
    file04[col] = file04[col].apply(convert_italian_decimal)

# Join diretto: clienti senza geo + master + file04
result = (no_geo_clients
          .merge(master[['customer_uuid', 'cap_norm']], on='customer_uuid')
          .merge(file04, left_on='cap_norm', right_on='CAP', how='inner'))

print(f"Clienti geo-codificabili: {len(result)}")

# Update database
updates = 0
with engine.connect() as connection:
    for _, row in result.iterrows():
        connection.execute(text("""
            UPDATE dim_customer_bi 
            SET latitudine = :lat, longitudine = :lon, superficie_kmq = :sup
            WHERE customer_uuid = :uuid
        """), {
            'lat': row['Latitudine'],
            'lon': row['Longitudine'], 
            'sup': row['Superficie_kmq'],
            'uuid': row['customer_uuid']
        })
        updates += 1
    connection.commit()

print(f"Aggiornati {updates} clienti")

# Verifica finale
result = engine.execute(text("SELECT COUNT(*) FROM dim_customer_bi WHERE latitudine IS NOT NULL")).fetchone()
print(f"TOTALE geo-codificati: {result[0]}")
