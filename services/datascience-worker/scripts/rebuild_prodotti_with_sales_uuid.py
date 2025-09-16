import pandas as pd
import os
from sqlalchemy import create_engine, text
import numpy as np

print("Rebuild prodotti includendo tutti gli UUID delle vendite...")

database_url = os.getenv('DATABASE_URL')
engine = create_engine(database_url)

# Carica dati
df_vendite = pd.read_csv('/app/data_exports/DF_VENDITE_RECENTI_CLEANED.csv', sep=';')
df_prodotti = pd.read_csv('/app/data_exports/DF_ARCHITETTURA_IBRIDA_PRODOTTI.csv', sep=';')

print(f"Vendite records: {len(df_vendite)}")
print(f"Prodotti records: {len(df_prodotti)}")

# UUID dalle vendite (tutti necessari)
required_uuids = set(df_vendite['product_uuid'].unique())
print(f"UUID richiesti dalle vendite: {len(required_uuids)}")

# Filtra prodotti per includere SOLO UUID necessari
df_prodotti_required = df_prodotti[df_prodotti['product_uuid'].isin(required_uuids)]

# Deduplicazione SOLO sui prodotti necessari
df_prodotti_clean = df_prodotti_required.loc[
    df_prodotti_required.groupby('product_uuid')['freq'].fillna(0).idxmax()
]

print(f"Prodotti finali (tutti necessari): {len(df_prodotti_clean)}")

# Svuota e ricarica tabella prodotti
with engine.connect() as connection:
    connection.execute(text("DELETE FROM dim_product_bi"))
    connection.commit()
    print("Tabella prodotti svuotata")

# Import prodotti corretti
df_prodotti_clean = df_prodotti_clean.replace({np.nan: None})
df_prodotti_clean.to_sql('dim_product_bi', engine, if_exists='append', index=False)

with engine.connect() as connection:
    result = connection.execute(text("SELECT COUNT(*) FROM dim_product_bi")).fetchone()
    print(f"Prodotti importati: {result[0]}")

# Verifica che tutti gli UUID vendite esistano ora
vendite_uuid = set(df_vendite['product_uuid'].unique())
with engine.connect() as connection:
    result = connection.execute(text("SELECT product_uuid FROM dim_product_bi"))
    db_uuid = {row[0] for row in result}

missing = vendite_uuid - db_uuid
print(f"UUID ancora mancanti: {len(missing)}")

if len(missing) == 0:
    print("SUCCESS: Tutti gli UUID delle vendite sono presenti nei prodotti")
else:
    print(f"WARNING: {len(missing)} UUID ancora mancanti")
