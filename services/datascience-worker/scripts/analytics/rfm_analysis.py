import pandas as pd
import numpy as np
from datetime import datetime, timedelta
from sqlalchemy import create_engine, text
import os

class RFMAnalysis:
    def __init__(self):
        self.database_url = os.getenv('DATABASE_URL')
        self.engine = create_engine(self.database_url)
        
    def calculate_rfm(self):
        """Calcola RFM scores per tutti i clienti"""
        print("Calculating RFM Analysis...")
        
        # Query per dati RFM
        query = """
        SELECT 
            c.customer_uuid,
            c.cliente,
            EXTRACT(DAY FROM CURRENT_DATE - MAX(f.data)) as recency_days,
            COUNT(DISTINCT f.data) as frequency,
            SUM(f.imponibile) as monetary
        FROM dim_customer_bi c
        JOIN fact_sales_bi f ON c.customer_uuid = f.customer_uuid
        GROUP BY c.customer_uuid, c.cliente
        """
        
        df = pd.read_sql(query, self.engine)
        
        # Calcolo quintili per score 1-5
        df['R_score'] = pd.qcut(df['recency_days'].rank(method='first'), 5, labels=[5,4,3,2,1])
        df['F_score'] = pd.qcut(df['frequency'].rank(method='first'), 5, labels=[1,2,3,4,5])
        df['M_score'] = pd.qcut(df['monetary'].rank(method='first'), 5, labels=[1,2,3,4,5])
        
        # RFM Score combinato
        df['RFM_Score'] = df['R_score'].astype(str) + df['F_score'].astype(str) + df['M_score'].astype(str)
        
        # Segmentazione business
        df['Segment'] = df['RFM_Score'].apply(self._classify_segment)
        
        return df
    
    def _classify_segment(self, rfm_score):
        """Classifica segmenti RFM"""
        if rfm_score in ['555', '554', '544', '545', '454', '455', '445']:
            return 'Champions'
        elif rfm_score in ['543', '444', '435', '355', '354', '345', '344', '335']:
            return 'Loyal Customers'
        elif rfm_score in ['512', '511', '422', '421', '412', '411', '311']:
            return 'New Customers'
        elif rfm_score in ['155', '154', '144', '214', '215', '115', '114']:
            return 'At Risk'
        elif rfm_score in ['155', '154', '144', '214', '215', '115']:
            return 'Cannot Lose Them'
        else:
            return 'Others'
            
    def save_to_database(self, df):
        """Salva risultati RFM in database"""
        # Crea tabella analytics se non esiste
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
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (customer_uuid) REFERENCES dim_customer_bi(customer_uuid)
        );
        """
        
        with self.engine.connect() as connection:
            connection.execute(text(create_table))
            connection.execute(text("DELETE FROM dim_customer_rfm"))
            connection.commit()
        
        # Prepara dati per insert
        df_save = df[['customer_uuid', 'cliente', 'recency_days', 'frequency', 'monetary', 
                     'R_score', 'F_score', 'M_score', 'RFM_Score', 'Segment']].copy()
        df_save.columns = ['customer_uuid', 'cliente', 'recency_days', 'frequency', 'monetary',
                          'r_score', 'f_score', 'm_score', 'rfm_score', 'segment']
        
        df_save.to_sql('dim_customer_rfm', self.engine, if_exists='append', index=False)
        print(f"RFM Analysis salvata per {len(df_save)} clienti")
        
        return df_save

if __name__ == "__main__":
    rfm = RFMAnalysis()
    df_rfm = rfm.calculate_rfm()
    rfm.save_to_database(df_rfm)
    
    # Stampa distribuzione segmenti
    print("\nDistribuzione Segmenti RFM:")
    print(df_rfm['Segment'].value_counts())
