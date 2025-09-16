import pandas as pd
import uuid

print("🔧 Ricreazione DF_ARCHITETTURA_IBRIDA_PRODOTTI.csv...")

# Carica file originali
try:
    arch_df = pd.read_csv('/app/data_exports/ARCHITETTURA_HYBRID_PROCESSED.csv', sep=';')
    print(f"✅ ARCHITETTURA_HYBRID_PROCESSED: {len(arch_df)} righe")
except FileNotFoundError:
    print("❌ File ARCHITETTURA_HYBRID_PROCESSED.csv non trovato")
    exit()

try:
    master_df = pd.read_csv('/app/data_exports/MASTER_ANAGRAFICA_PRODOTTI.csv', sep=';')
    print(f"✅ MASTER_ANAGRAFICA_PRODOTTI: {len(master_df)} righe")
except FileNotFoundError:
    print("❌ File MASTER_ANAGRAFICA_PRODOTTI.csv non trovato")
    exit()

# JOIN per codice_norm
joined_by_code = arch_df.merge(master_df, on='codice_norm', how='left', suffixes=('', '_master'))
code_matches = joined_by_code['product_uuid'].notna().sum()
print(f"🔗 Match per codice_norm: {code_matches}")

# Genera UUID per prodotti senza match
still_no_uuid = joined_by_code['product_uuid'].isna()
new_uuid_count = still_no_uuid.sum()

for idx in joined_by_code[still_no_uuid].index:
    joined_by_code.loc[idx, 'product_uuid'] = str(uuid.uuid4())
print(f"🆕 UUID generati: {new_uuid_count}")

# Colonne finali
final_cols = [
    'codice_norm', 'nome_prodotto', 'categoria', 'classe_prodotto', 'tipo_prodotto', 
    'specif', 'business_flag', 'technical_specs', 'fonte',
    'prezzo_unitario', 'median_price', 'freq', 'prezzo_unitario_medio',
    'data_primo_acquisto', 'data_ultimo_acquisto', 'note', 'product_uuid'
]

result_df = joined_by_code[final_cols].copy()
result_df.to_csv('/app/data_exports/DF_ARCHITETTURA_IBRIDA_PRODOTTI.csv', sep=';', index=False)

print(f"✅ COMPLETATO! File ricreato: {len(result_df)} prodotti")
print("📁 Salvato: DF_ARCHITETTURA_IBRIDA_PRODOTTI.csv")
