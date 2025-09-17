import pandas as pd
import numpy as np
from sqlalchemy import create_engine, text
import os

class CohortAnalysis:
    def __init__(self):
        self.database_url = os.getenv('DATABASE_URL')
        self.engine = create_engine(self.database_url)
        
    def calculate_cohorts(self):
        """Calcola retention rate per coorte mensile"""
        print("Calculating Cohort Analysis...")
        
        query = """
        SELECT 
            c.customer_uuid,
            c.data_primo_ordine,
            f.data as purchase_date,
            f.imponibile
        FROM dim_customer_bi c
        JOIN fact_sales_bi f ON c.customer_uuid = f.customer_uuid
        ORDER BY c.customer_uuid, f.data
        """
        
        df = pd.read_sql(query, self.engine)
        df['data_primo_ordine'] = pd.to_datetime(df['data_primo_ordine'])
        df['purchase_date'] = pd.to_datetime(df['purchase_date'])
        
        # Definisci coorte (mese primo acquisto)
        df['cohort_month'] = df['data_primo_ordine'].dt.to_period('M')
        
        # Calcola period number (mesi dalla coorte)
        df['period_number'] = (df['purchase_date'].dt.to_period('M') - df['cohort_month']).apply(attrgetter('n'))
        
        # Cohort table
        cohort_data = df.groupby(['cohort_month', 'period_number'])['customer_uuid'].nunique().reset_index()
        cohort_counts = cohort_data.pivot(index='cohort_month', columns='period_number', values='customer_uuid')
        
        # Cohort sizes (clienti nel mese 0)
        cohort_sizes = df.groupby('cohort_month')['customer_uuid'].nunique()
        
        # Retention rates
        retention_table = cohort_counts.divide(cohort_sizes, axis=0)
        
        return retention_table, cohort_counts
        
    def save_to_database(self, retention_table):
        """Salva cohort data in database"""
        # Converti in formato database-friendly
        retention_df = retention_table.reset_index()
        retention_melted = retention_df.melt(id_vars=['cohort_month'], var_name='period_number', value_name='retention_rate')
        retention_melted = retention_melted.dropna()
        retention_melted['cohort_month'] = retention_melted['cohort_month'].astype(str)
        
        # Crea tabella cohort
        create_table = """
        CREATE TABLE IF NOT EXISTS fact_cohort_analysis (
            id SERIAL PRIMARY KEY,
            cohort_month VARCHAR(10),
            period_number INTEGER,
            retention_rate DECIMAL(5,4),
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
        """
        
        with self.engine.connect() as connection:
            connection.execute(text(create_table))
            connection.execute(text("DELETE FROM fact_cohort_analysis"))
            connection.commit()
            
        retention_melted.to_sql('fact_cohort_analysis', self.engine, if_exists='append', index=False)
        print(f"Cohort analysis salvata per {len(retention_melted)} data points")

if __name__ == "__main__":
    from operator import attrgetter
    cohort = CohortAnalysis()
    retention_table, cohort_counts = cohort.calculate_cohorts()
    cohort.save_to_database(retention_table)
    
    print("\nRetention Rate Table (primi 6 mesi):")
    print(retention_table.iloc[:, :6].round(3))
