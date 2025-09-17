from sqlalchemy import create_engine, text
import os

def clean_inconsistent_dates():
    """Pulisce date inconsistenti per analytics affidabili"""
    database_url = os.getenv('DATABASE_URL')
    engine = create_engine(database_url)
    
    with engine.connect() as connection:
        # Fix 1: Elimina date future (2 record)
        result = connection.execute(text("""
            UPDATE dim_customer_bi 
            SET data_primo_ordine = NULL
            WHERE data_primo_ordine > CURRENT_DATE
        """))
        print(f"Date future corrette: {result.rowcount}")
        
        # Fix 2: Per date inconsistenti, usa la prima vendita come primo ordine
        result = connection.execute(text("""
            UPDATE dim_customer_bi 
            SET data_primo_ordine = (
                SELECT MIN(f.data)
                FROM fact_sales_bi f 
                WHERE f.customer_uuid = dim_customer_bi.customer_uuid
            )
            WHERE customer_uuid IN (
                SELECT customer_uuid FROM fact_sales_bi
            )
            AND (data_primo_ordine IS NULL OR data_primo_ordine > '2025-09-16')
        """))
        print(f"Date primo ordine ricalcolate: {result.rowcount}")
        
        # Fix 3: Aggiorna data ultimo ordine
        result = connection.execute(text("""
            UPDATE dim_customer_bi 
            SET data_ultimo_ordine = (
                SELECT MAX(f.data)
                FROM fact_sales_bi f 
                WHERE f.customer_uuid = dim_customer_bi.customer_uuid
            )
            WHERE customer_uuid IN (
                SELECT customer_uuid FROM fact_sales_bi
            )
        """))
        print(f"Date ultimo ordine aggiornate: {result.rowcount}")
        
        connection.commit()
        print("Data cleaning completato")

if __name__ == "__main__":
    clean_inconsistent_dates()
