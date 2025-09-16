import pandas as pd
import os
from sqlalchemy import create_engine, text
import numpy as np

database_url = os.getenv('DATABASE_URL')
engine = create_engine(database_url)

with engine.connect() as connection:
    connection.execute(text("DELETE FROM dim_customer_bi"))
    connection.commit()

df = pd.read_csv('/app/data_exports/MASTER_ANAGRAFICA_CLIENTI.csv', sep=';')
df = df.replace({np.nan: None})
df.to_sql('dim_customer_bi', engine, if_exists='append', index=False)
print("✅ Clienti importati")
