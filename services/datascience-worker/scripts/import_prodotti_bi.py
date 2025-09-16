import pandas as pd
import os
from sqlalchemy import create_engine, text
import numpy as np

print("📦 Import Prodotti nel Data Warehouse BI...")

database_url = os.getenv('DATABASE_URL', 'postgresql://postgres:mysecretpassword@db:5432/nexus_crm')
engine = create_engine(database_url)

# SVUOTA TABELLA PRIMA DELL'IMPORT
with engine.connect() as connection:
    connection.execute(text("DELETE FROM dim_product_bi"))
    connection.commit()
    print("🗑️ Tabella dim_product_bi svuotata")

# Carica e importa
df = pd.read_csv('/app/data_exports/DF_ARCHITETTURA_IBRIDA_PRODOTTI.csv', sep=';')
df = df.replace({np.nan: None})
df.to_sql('dim_product_bi', engine, if_exists='append', index=False)

with engine.connect() as connection:
    result = connection.execute(text("SELECT COUNT(*) FROM dim_product_bi")).fetchone()
    print(f"✅ Import completato: {result[0]} prodotti")
