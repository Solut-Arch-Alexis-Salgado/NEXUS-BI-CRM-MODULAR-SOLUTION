import pandas as pd
import uuid
import os
from sqlalchemy import create_engine, text
import numpy as np

print("Recupero prodotti mancanti dalle vendite...")

# Carica dati con gestione warning
vendite = pd.read_csv('/app/data_exports/DF_VENDITE_RECENTI_CLEANED.csv', sep=';', low_memory=False)
prodotti_dd = pd.read_csv('/app/data_exports/DF_ARCHITETTURA_PRODOTTI_DEDUPLICATED.csv', sep=';')

vendite_uuid = set(vendite['product_uuid'].dropna().unique())  # Rimuovi NaN
prodotti_dd_uuid = set(prodotti_dd['product_uuid'].unique())
missing_uuid = vendite_uuid - prodotti_dd_uuid

print(f"UUID da recuperare: {len(missing_uuid)}")

# Crea prodotti sintetici
recovered = []

for uuid_missing in missing_uuid:
    try:
        sample_records = vendite[vendite['product_uuid'] == uuid_missing]
        
        if len(sample_records) == 0:
            continue
            
        vendita_sample = sample_records.iloc[0]
        
        total_imponibile = sample_records['imponibile'].sum()
        total_quantita = sample_records['quantita'].sum()
        avg_price = total_imponibile / total_quantita if total_quantita > 0 else 0
        
        synthetic_product = {
            'product_uuid': uuid_missing,
            'codice_norm': str(vendita_sample.get('codice', 'UNKNOWN'))[:50],
            'nome_prodotto': str(vendita_sample.get('nome', 'PRODOTTO NON CATALOGATO'))[:100],
            'categoria': 'NON_CLASSIFICATO',
            'classe_prodotto': 'UNKNOWN',
            'tipo_prodotto': None,
            'specif': None,
            'business_flag': 'VENDITA_ATTIVA',
            'technical_specs': '{"specializzazione": "UNKNOWN"}',
            'fonte': 'recovered_from_sales',
            'prezzo_unitario': None,
            'median_price': round(avg_price, 2),
            'freq': len(sample_records),
            'prezzo_unitario_medio': round(avg_price, 2),
            'data_primo_acquisto': None,
            'data_ultimo_acquisto': None,
            'note': 'Recuperato da vendite - prodotto non catalogato'
        }
        recovered.append(synthetic_product)
        
    except Exception as e:
        print(f"Errore processing UUID {uuid_missing}: {e}")
        continue

print(f"Prodotti sintetici creati: {len(recovered)}")

if recovered:
    df_recovered = pd.DataFrame(recovered)
    df_recovered = df_recovered.replace({np.nan: None})
    
    database_url = os.getenv('DATABASE_URL')
    engine = create_engine(database_url)
    
    df_recovered.to_sql('dim_product_bi', engine, if_exists='append', index=False)
    
    with engine.connect() as connection:
        result = connection.execute(text("SELECT COUNT(*) FROM dim_product_bi")).fetchone()
        print(f"Totale prodotti nel database: {result[0]}")

print("Recupero completato")
