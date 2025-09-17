from sqlalchemy import create_engine, text
import pandas as pd
import os

def fix_cap_zero_padding():
    """Correggi CAP aggiungendo zeri iniziali e recupera da vendite"""
    
    database_url = os.getenv('DATABASE_URL')
    engine = create_engine(database_url)
    
    print("STEP 1: Correzione CAP con zero-padding")
    
    # Fix CAP numerici aggiungendo zeri
    with engine.connect() as connection:
        # Converti CAP numerici in formato 5 cifre
        result = connection.execute(text("""
            UPDATE dim_customer_bi 
            SET cap = LPAD(cap::text, 5, '0')
            WHERE cap IS NOT NULL 
            AND cap != '0'
            AND length(cap) < 5
        """))
        print(f"CAP corretti con zero-padding: {result.rowcount}")
        
        connection.commit()
    
    print("\nSTEP 2: Recupero CAP da vendite per clienti con CAP=0 o NULL")
    
    # Carica file vendite raw per recuperare CAP corretti
    vendite_raw = pd.read_csv('/app/data_sources/01_raw_sales_export.csv', low_memory=False)
    print(f"Records vendite raw: {len(vendite_raw)}")
    
    # Identifica colonne CAP nelle vendite
    cap_columns = [col for col in vendite_raw.columns if 'cap' in col.lower()]
    print(f"Colonne CAP trovate: {cap_columns}")
    
    # Carica clienti con CAP mancanti/errati
    clienti_no_cap = pd.read_sql("""
        SELECT customer_uuid, cliente, cap, citta, provincia
        FROM dim_customer_bi 
        WHERE cap IN ('0', '00000') OR cap IS NULL
    """, engine)
    
    print(f"Clienti senza CAP valido: {len(clienti_no_cap)}")
    
    # Match per nome cliente (assumendo che cliente sia presente nelle vendite)
    if 'cliente' in vendite_raw.columns and len(cap_columns) > 0:
        cap_col = cap_columns[0]  # Usa prima colonna CAP trovata
        
        # Crea mapping cliente -> CAP dalle vendite
        vendite_cap = vendite_raw[['cliente', cap_col]].dropna()
        vendite_cap[cap_col] = vendite_cap[cap_col].astype(str).str.zfill(5)
        cliente_cap_map = vendite_cap.drop_duplicates('cliente').set_index('cliente')[cap_col].to_dict()
        
        print(f"Mapping clienti->CAP dalle vendite: {len(cliente_cap_map)}")
        
        # Aggiorna database
        updates = 0
        with engine.connect() as connection:
            for _, row in clienti_no_cap.iterrows():
                cliente = row['cliente']
                if cliente in cliente_cap_map:
                    nuovo_cap = cliente_cap_map[cliente]
                    
                    connection.execute(text("""
                        UPDATE dim_customer_bi 
                        SET cap = :cap
                        WHERE customer_uuid = :uuid
                    """), {
                        'cap': nuovo_cap,
                        'uuid': row['customer_uuid']
                    })
                    updates += 1
            
            connection.commit()
        
        print(f"CAP recuperati dalle vendite: {updates}")
    
    print("\nSTEP 3: Verifica finale")
    with engine.connect() as connection:
        result = connection.execute(text("""
            SELECT 
                COUNT(*) as total,
                COUNT(CASE WHEN cap NOT IN ('0', '00000') AND cap IS NOT NULL THEN 1 END) as valid_caps,
                COUNT(CASE WHEN length(cap) = 5 THEN 1 END) as five_digit_caps
            FROM dim_customer_bi
        """)).fetchone()
        
        print(f"Totale clienti: {result[0]}")
        print(f"CAP validi: {result[1]} ({result[1]/result[0]*100:.1f}%)")
        print(f"CAP formato corretto (5 cifre): {result[2]} ({result[2]/result[0]*100:.1f}%)")

if __name__ == "__main__":
    fix_cap_zero_padding()
