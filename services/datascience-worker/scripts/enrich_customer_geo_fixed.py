import pandas as pd
from sqlalchemy import create_engine, text
import os

def convert_italian_decimal(value):
    """Converte numeri italiani (virgola) in formato database (punto)"""
    if pd.isna(value):
        return None
    if isinstance(value, str):
        return float(value.replace(',', '.'))
    return float(value)

def enrich_geographic_data():
    """Arricchisci clienti con fix formato numerico"""
    
    database_url = os.getenv('DATABASE_URL')
    engine = create_engine(database_url)
    
    # Carica clienti database
    db_customers = pd.read_sql("SELECT customer_uuid, cap FROM dim_customer_bi", engine)
    print(f"Clienti in database: {len(db_customers)}")
    
    # Carica file geografico con fix encoding
    geo_file = pd.read_csv('/app/data_sources/04_master_client_anagraphics.csv')
    print(f"Records file geografico: {len(geo_file)}")
    
    # Fix conversione numeri italiani
    for col in ['Latitudine', 'Longitudine', 'Superficie_kmq', 'Cluster_M', 'Cluster_G']:
        if col in geo_file.columns:
            geo_file[col] = geo_file[col].apply(convert_italian_decimal)
    
    # Prepara mapping CAP -> coordinate
    cap_geo = geo_file[['CAP', 'Latitudine', 'Longitudine', 'Superficie_kmq', 
                       'Cluster_M', 'Nome_Mercato', 'Cluster_G', 'Nome_Geoagrafico']].copy()
    cap_geo = cap_geo.dropna(subset=['CAP', 'Latitudine', 'Longitudine'])
    cap_geo = cap_geo.drop_duplicates(subset=['CAP'])
    
    # Match clienti DB con geo data
    db_customers['cap_numeric'] = pd.to_numeric(db_customers['cap'], errors='coerce')
    enriched = db_customers.merge(cap_geo, left_on='cap_numeric', right_on='CAP', how='left')
    
    matches = enriched['Latitudine'].notna().sum()
    print(f"Match riusciti: {matches}/{len(db_customers)} ({matches/len(db_customers)*100:.1f}%)")
    
    return enriched

def update_database_schema(enriched_df):
    """Aggiorna database con conversione corretta"""
    
    database_url = os.getenv('DATABASE_URL')
    engine = create_engine(database_url)
    
    # Aggiungi colonne se non esistono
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
    print("Schema aggiornato")
    
    # Update con valori numerici corretti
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
                'lat': float(row['Latitudine']),  # Conversione esplicita
                'lon': float(row['Longitudine']),
                'superficie': float(row['Superficie_kmq']) if pd.notna(row['Superficie_kmq']) else None,
                'cluster_m': float(row['Cluster_M']) if pd.notna(row['Cluster_M']) else None,
                'nome_mercato': str(row['Nome_Mercato']) if pd.notna(row['Nome_Mercato']) else None,
                'cluster_g': float(row['Cluster_G']) if pd.notna(row['Cluster_G']) else None,
                'nome_geo': str(row['Nome_Geoagrafico']) if pd.notna(row['Nome_Geoagrafico']) else None,
                'uuid': row['customer_uuid']
            })
            updates += 1
            
        connection.commit()
    
    print(f"Enrichment completato: {updates} clienti geo-codificati")
    return updates

if __name__ == "__main__":
    enriched = enrich_geographic_data()
    updates = update_database_schema(enriched)
    
    # Verifica risultato
    database_url = os.getenv('DATABASE_URL')
    engine = create_engine(database_url)
    with engine.connect() as connection:
        result = connection.execute(text("SELECT COUNT(*) FROM dim_customer_bi WHERE latitudine IS NOT NULL")).fetchone()
        print(f"Verifica finale: {result[0]} clienti con coordinate nel database")
