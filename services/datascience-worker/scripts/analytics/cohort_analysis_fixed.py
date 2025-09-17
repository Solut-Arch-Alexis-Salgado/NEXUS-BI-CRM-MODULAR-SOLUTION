import pandas as pd
import numpy as np
from sqlalchemy import create_engine, text
import os

class CohortAnalysisFixed:
    def __init__(self):
        self.database_url = os.getenv('DATABASE_URL')
        self.engine = create_engine(self.database_url)
        
    def calculate_cohorts(self):
        """Cohort analysis con gestione NULL dates"""
        print("Calculating Cohort Analysis (Fixed Version)...")
        
        query = """
        SELECT 
            c.customer_uuid,
            c.data_primo_ordine::date as first_order_date,
            f.data::date as purchase_date,
            f.imponibile
        FROM dim_customer_bi c
        JOIN fact_sales_bi f ON c.customer_uuid = f.customer_uuid
        WHERE c.data_primo_ordine IS NOT NULL
        AND f.data IS NOT NULL
        ORDER BY c.customer_uuid, f.data
        """
        
        df = pd.read_sql(query, self.engine)
        print(f"Records caricati: {len(df)} (clienti con date valide)")
        
        df['first_order_date'] = pd.to_datetime(df['first_order_date'])
        df['purchase_date'] = pd.to_datetime(df['purchase_date'])
        
        # Definisci coorte (mese primo acquisto)
        df['cohort_month'] = df['first_order_date'].dt.to_period('M')
        
        # Calcola period number (mesi dalla coorte)
        df['purchase_period'] = df['purchase_date'].dt.to_period('M')
        df['period_number'] = (df['purchase_period'] - df['cohort_month']).apply(lambda x: x.n if pd.notna(x) else 0)
        
        # Cohort table
        cohort_data = df.groupby(['cohort_month', 'period_number'])['customer_uuid'].nunique().reset_index()
        cohort_counts = cohort_data.pivot(index='cohort_month', columns='period_number', values='customer_uuid')
        
        # Cohort sizes (clienti nel mese 0)
        cohort_sizes = df.groupby('cohort_month')['customer_uuid'].nunique()
        
        # Retention rates
        retention_table = cohort_counts.divide(cohort_sizes, axis=0)
        
        # Statistiche di base
        clients_with_cohort = df['customer_uuid'].nunique()
        print(f"Clienti in cohort analysis: {clients_with_cohort}")
        print(f"Coorte mensili: {len(cohort_sizes)}")
        print(f"Range coorte: {cohort_sizes.index.min()} - {cohort_sizes.index.max()}")
        
        return retention_table, cohort_counts, cohort_sizes
        
    def save_to_database(self, retention_table, cohort_sizes):
        """Salva cohort data con gestione errori"""
        try:
            # Converti in formato database-friendly
            retention_df = retention_table.reset_index()
            retention_melted = retention_df.melt(id_vars=['cohort_month'], var_name='period_number', value_name='retention_rate')
            retention_melted = retention_melted.dropna()
            retention_melted['cohort_month'] = retention_melted['cohort_month'].astype(str)
            
            # Aggiungi cohort size
            cohort_size_df = cohort_sizes.reset_index()
            cohort_size_df['cohort_month'] = cohort_size_df['cohort_month'].astype(str)
            cohort_size_df.rename(columns={'customer_uuid': 'cohort_size'}, inplace=True)
            
            retention_final = retention_melted.merge(cohort_size_df, on='cohort_month')
            
            # Crea tabella cohort
            create_table = """
            CREATE TABLE IF NOT EXISTS fact_cohort_analysis (
                id SERIAL PRIMARY KEY,
                cohort_month VARCHAR(10),
                period_number INTEGER,
                retention_rate DECIMAL(5,4),
                cohort_size INTEGER,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
            """
            
            with self.engine.connect() as connection:
                connection.execute(text(create_table))
                connection.execute(text("DELETE FROM fact_cohort_analysis"))
                connection.commit()
                
            retention_final.to_sql('fact_cohort_analysis', self.engine, if_exists='append', index=False)
            print(f"Cohort analysis salvata: {len(retention_final)} data points")
            
            return retention_final
            
        except Exception as e:
            print(f"Errore salvataggio cohort: {e}")
            return None

if __name__ == "__main__":
    cohort = CohortAnalysisFixed()
    retention_table, cohort_counts, cohort_sizes = cohort.calculate_cohorts()
    result = cohort.save_to_database(retention_table, cohort_sizes)
    
    if result is not None:
        print("\nCohort Sizes per mese:")
        print(cohort_sizes.head(10))
        print("\nRetention Rate esempi (primi 6 periodi):")
        if len(retention_table.columns) >= 6:
            print(retention_table.iloc[:, :6].round(3))
        else:
            print(retention_table.round(3))
