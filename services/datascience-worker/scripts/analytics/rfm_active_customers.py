import pandas as pd
from sqlalchemy import create_engine, text
import os

def rfm_active_only():
    """RFM analysis solo per i 317 clienti con vendite effettive"""
    database_url = os.getenv('DATABASE_URL')
    engine = create_engine(database_url)
    
    query = """
    SELECT 
        c.customer_uuid,
        c.cliente,
        CURRENT_DATE - MAX(f.data) as recency_days,
        COUNT(DISTINCT f.data) as frequency,
        SUM(f.imponibile) as monetary
    FROM dim_customer_bi c
    JOIN fact_sales_bi f ON c.customer_uuid = f.customer_uuid
    WHERE f.data BETWEEN '2024-07-01' AND CURRENT_DATE
    AND c.data_primo_ordine IS NOT NULL
    AND c.data_primo_ordine <= CURRENT_DATE
    GROUP BY c.customer_uuid, c.cliente
    HAVING COUNT(*) >= 1
    """
    
    df = pd.read_sql(query, engine)
    print(f"Clienti attivi analizzati: {len(df)}")
    return df

if __name__ == "__main__":
    result = rfm_active_only()
    print("Range dati puliti:")
    print(f"Recency: {result['recency_days'].min()}-{result['recency_days'].max()}")
    print(f"Frequency: {result['frequency'].min()}-{result['frequency'].max()}")
    print(f"Monetary: {result['monetary'].min():.2f}-{result['monetary'].max():.2f}")
