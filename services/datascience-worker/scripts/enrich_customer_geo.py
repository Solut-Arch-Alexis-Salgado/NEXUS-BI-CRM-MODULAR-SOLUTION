import pandas as pd
from sqlalchemy import create_engine, text
import os

def enrich_geographic_data():
    """Arricchisci clienti DB con dati geografici da file 04"""
    
    database_url = os.getenv('DATABASE_URL')
    engine = create_engine(database_url)
    
    # Carica clienti attuali database
    db_customers = pd.read_sql("SELECT * FROM dim_customer_bi", engine)
    print(f"Clienti in database: {len(db_customers)}")
    
    # Carica file geografico completo
    geo_file = pd.read_csv('/app/data_sources/04_master_client_anagraphics.csv')
    print(f"Records file geografico: {len(geo_file)}")
    
    # Match 1: Per CAP (più affidabile per geo-coding)
    cap_geo = geo_file[['CAP', 'Latitudine', 'Longitudine', 'Superficie_kmq', 
                       'Cluster_M', 'Nome_Mercato', 'Cluster_G', 'Nome_Geoagrafico']].copy()
    cap_geo = cap_geo.dropna(subset=['CAP', 'Latitudine', 'Longitudine'])
    cap_geo = cap_geo.drop_duplicates(subset=['CAP'])  # Un CAP = una coordinata
    
    # Match database clienti con geo data
    db_customers['cap_numeric'] = pd.to_numeric(db_customers['cap'], errors='coerce')
    cap_geo['CAP'] = pd.to_numeric(cap_geo['CAP'], errors='coerce')
    
    enriched = db_customers.merge(cap_geo, left_on='cap_numeric', right_on='CAP', how='left')
    matches = enriched['Latitudine'].notna().sum()
    
    print(f"Match riusciti per CAP: {matches}/{len(db_customers)} ({matches/len(db_customers)*100:.1f}%)")
    
    return enriched, matches

def update_database_schema(enriched_df):
    """Aggiorna schema e popola dati geografici"""
    
    database_url = os.getenv('DATABASE_URL')
    engine = create_engine(database_url)
    
    # Step 1: Aggiungi colonne geografiche
    alter_commands = [
        "ALTER TABLE dim_customer_bi ADD COLUMN IF NOT EXISTS latitudine DECIMAL(10,7);",
        "ALTER TABLE dim_customer_bi ADD COLUMN IF NOT EXISTS longitudine DECIMAL(10,7);", 
        "ALTER TABLE dim_customer_bi ADD COLUMN IF NOT EXISTS superficie_kmq DECIMAL(10,2);",
        "ALTER TABLE dim_customer_bi ADD COLUMN IF NOT EXISTS cluster_m DECIMAL(3,1);",
        "ALTER TABLE dim_customer_bi ADD COLUMN IF NOT EXISTS nome_mercato VARCHAR(100);",
        "ALTER TABLE dim_customer_bi ADD COLUMN IF NOT EXISTS cluster_g DECIMAL(3,1);",
        "ALTER TABLE dim_customer_bi ADD COLUMN IF NOT EXISTS nome_geografico VARCHAR(100);"
    ]
    
    with engine.connect() as connection:
        for cmd in alter_commands:
            connection.execute(text(cmd))
        connection.commit()
    print("Schema database aggiornato con colonne geografiche")
    
    # Step 2: Update records con dati geografici
    updates = 0
    with engine.connect() as connection:
        for _, row in enriched_df[enriched_df['Latitudine'].notna()].iterrows():
            update_sql = text("""
                UPDATE dim_customer_bi 
                SET latitudine = :lat,
                    longitudine = :lon,
                    superficie_kmq = :superficie,
                    cluster_m = :cluster_m,
                    nome_mercato = :nome_mercato,
                    cluster_g = :cluster_g,
                    nome_geografico = :nome_geo
                WHERE customer_uuid = :uuid
            """)
            
            connection.execute(update_sql, {
                'lat': row['Latitudine'],
                'lon': row['Longitudine'], 
                'superficie': row['Superficie_kmq'],
                'cluster_m': row.get('Cluster_M'),
                'nome_mercato': row.get('Nome_Mercato'),
                'cluster_g': row.get('Cluster_G'),
                'nome_geo': row.get('Nome_Geoagrafico'),
                'uuid': row['customer_uuid']
            })
            updates += 1
            
        connection.commit()
    
    print(f"Aggiornati {updates} clienti con dati geografici")
    return updates

if __name__ == "__main__":
    enriched, matches = enrich_geographic_data()
    if matches > 0:
        updates = update_database_schema(enriched)
        print(f"Enrichment completato: {updates} clienti con coordinate")
    else:
        print("Nessun match trovato - verifica formato CAP")
