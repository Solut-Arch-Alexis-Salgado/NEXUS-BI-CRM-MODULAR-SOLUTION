import pandas as pd
import numpy as np
from datetime import datetime, timedelta
from sqlalchemy import create_engine, text
import os

class RFMAnalysisFixed:
    def __init__(self):
        self.database_url = os.getenv('DATABASE_URL')
        self.engine = create_engine(self.database_url)
        
    def calculate_rfm(self):
        """Calcola RFM con gestione robusta dei tipi dati"""
        print("Calculating RFM Analysis (Fixed Version)...")
        
        # Query robusta con cast espliciti
        query = """
        SELECT 
            c.customer_uuid,
            c.cliente,
            CURRENT_DATE - MAX(f.data::date) as recency_days,
            COUNT(DISTINCT f.data) as frequency,
            SUM(f.imponibile) as monetary
        FROM dim_customer_bi c
        JOIN fact_sales_bi f ON c.customer_uuid = f.customer_uuid
        WHERE f.data IS NOT NULL
        GROUP BY c.customer_uuid, c.cliente
        HAVING MAX(f.data::date) IS NOT NULL
        """
        
        try:
            df = pd.read_sql(query, self.engine)
            print(f"Dati RFM caricati per {len(df)} clienti")
            
            # Converti recency_days in numeric se è interval
            if df['recency_days'].dtype == 'object':
                df['recency_days'] = df['recency_days'].apply(lambda x: x.days if hasattr(x, 'days') else 0)
            
            # Verifica data quality
            print(f"Range recency: {df['recency_days'].min()}-{df['recency_days'].max()} giorni")
            print(f"Range frequency: {df['frequency'].min()}-{df['frequency'].max()} ordini") 
            print(f"Range monetary: {df['monetary'].min():.2f}-{df['monetary'].max():.2f} €")
            
            # Calcolo quintili con gestione edge cases
            if len(df) >= 5:
                df['R_score'] = pd.qcut(df['recency_days'].rank(method='first'), 5, labels=[5,4,3,2,1], duplicates='drop')
                df['F_score'] = pd.qcut(df['frequency'].rank(method='first'), 5, labels=[1,2,3,4,5], duplicates='drop')
                df['M_score'] = pd.qcut(df['monetary'].rank(method='first'), 5, labels=[1,2,3,4,5], duplicates='drop')
            else:
                print("WARNING: Troppo pochi clienti per quintili, usando quartili")
                df['R_score'] = pd.cut(df['recency_days'], 4, labels=[4,3,2,1])
                df['F_score'] = pd.cut(df['frequency'], 4, labels=[1,2,3,4])  
                df['M_score'] = pd.cut(df['monetary'], 4, labels=[1,2,3,4])
            
            # Gestisci NaN scores
            df['R_score'] = df['R_score'].fillna(3)
            df['F_score'] = df['F_score'].fillna(3)
            df['M_score'] = df['M_score'].fillna(3)
            
            # RFM Score combinato
            df['RFM_Score'] = df['R_score'].astype(str) + df['F_score'].astype(str) + df['M_score'].astype(str)
            
            # Segmentazione semplificata
            df['Segment'] = df.apply(self._classify_segment_simple, axis=1)
            
            return df
            
        except Exception as e:
            print(f"ERRORE SQL: {e}")
            return None
    
    def _classify_segment_simple(self, row):
        """Segmentazione semplificata basata su R,F,M scores"""
        r, f, m = int(row['R_score']), int(row['F_score']), int(row['M_score'])
        
        if r >= 4 and f >= 4 and m >= 4:
            return 'Champions'
        elif r >= 3 and f >= 3 and m >= 3:
            return 'Loyal Customers'  
        elif r >= 4 and f <= 2:
            return 'New Customers'
        elif r <= 2 and f >= 3 and m >= 3:
            return 'At Risk'
        elif r <= 2 and f <= 2 and m >= 4:
            return 'Cannot Lose Them'
        else:
            return 'Others'
            
    def save_to_database(self, df):
        """Salva con gestione errori"""
        if df is None or len(df) == 0:
            print("Nessun dato da salvare")
            return
            
        try:
            # Crea tabella con IF NOT EXISTS
            create_table = """
            CREATE TABLE IF NOT EXISTS dim_customer_rfm (
                customer_uuid VARCHAR(255) PRIMARY KEY,
                cliente TEXT,
                recency_days INTEGER,
                frequency INTEGER,
                monetary DECIMAL(18,2),
                r_score INTEGER,
                f_score INTEGER, 
                m_score INTEGER,
                rfm_score VARCHAR(3),
                segment VARCHAR(50),
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
            """
            
            with self.engine.connect() as connection:
                connection.execute(text(create_table))
                connection.execute(text("DELETE FROM dim_customer_rfm"))
                connection.commit()
            
            # Prepara dati
            df_save = df[['customer_uuid', 'cliente', 'recency_days', 'frequency', 'monetary', 
                         'R_score', 'F_score', 'M_score', 'RFM_Score', 'Segment']].copy()
            df_save.columns = ['customer_uuid', 'cliente', 'recency_days', 'frequency', 'monetary',
                              'r_score', 'f_score', 'm_score', 'rfm_score', 'segment']
            
            # Converti scores in int
            for col in ['r_score', 'f_score', 'm_score']:
                df_save[col] = df_save[col].astype(int)
            
            df_save.to_sql('dim_customer_rfm', self.engine, if_exists='append', index=False)
            print(f"RFM Analysis salvata per {len(df_save)} clienti")
            
            return df_save
            
        except Exception as e:
            print(f"Errore salvataggio: {e}")
            return None

if __name__ == "__main__":
    rfm = RFMAnalysisFixed()
    df_rfm = rfm.calculate_rfm()
    if df_rfm is not None:
        result = rfm.save_to_database(df_rfm)
        if result is not None:
            print("\nDistribuzione Segmenti RFM:")
            print(df_rfm['Segment'].value_counts())
