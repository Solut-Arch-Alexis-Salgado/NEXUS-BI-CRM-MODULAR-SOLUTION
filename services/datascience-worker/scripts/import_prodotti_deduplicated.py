import pandas as pd
import os
from sqlalchemy import create_engine, text
import numpy as np

print("Import Prodotti Deduplicated...")

database_url = os.getenv('DATABASE_URL')
engine = create_engine(database_url)

# Carica file deduplicated
df = pd.read_csv('/app/data_exports/DF_ARCHITETTURA_PRODOTTI_DEDUPLICATED.csv', sep=';')
print(f"Prodotti da importare: {len(df)}")
print(f"UUID unici: {df['product_uuid'].nunique()}")

# Gestisci NULL
df = df.replace({np.nan: None})

# Import
df.to_sql('dim_product_bi', engine, if_exists='append', index=False)

with engine.connect() as connection:
    result = connection.execute(text("SELECT COUNT(*) FROM dim_product_bi")).fetchone()
    print(f"SUCCESS: {result[0]} prodotti importati")
