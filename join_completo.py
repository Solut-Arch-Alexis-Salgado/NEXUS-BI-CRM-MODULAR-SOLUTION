import pandas as pd
import uuid

print("🚀 JOIN INTELLIGENTE con fallback...")

# Leggi i file
print("📖 Caricamento file...")
arch_df = pd.read_csv('./data_exports/ARCHITETTURA_HYBRID_PROCESSED.csv', sep=';')
master_df = pd.read_csv('./data_exports/MASTER_ANAGRAFICA_PRODOTTI.csv', sep=';')

print(f"ARCHITETTURA: {len(arch_df)} righe")
print(f"MASTER: {len(master_df)} righe")

# JOIN 1: Per codice_norm (match esatto)
print("🔗 JOIN 1: codice_norm...")
joined_by_code = arch_df.merge(master_df, on='codice_norm', how='left', suffixes=('', '_master'))

# Conta match per codice_norm
code_matches = joined_by_code['product_uuid'].notna().sum()
print(f"✅ Match per codice_norm: {code_matches}")

# JOIN 2: Per nome_prodotto (per i rimanenti)
print("🔗 JOIN 2: nome_prodotto fallback...")
no_uuid = joined_by_code['product_uuid'].isna()
remaining = joined_by_code[no_uuid].copy()

if len(remaining) > 0:
    # Prova match per nome_prodotto  
    name_match = remaining.merge(
        master_df[['nome_prodotto', 'product_uuid', 'prezzo_unitario', 'median_price', 'freq', 'prezzo_unitario_medio', 'data_primo_acquisto', 'data_ultimo_acquisto', 'note']],
        on='nome_prodotto', how='left', suffixes=('', '_name')
    )
    
    # Aggiorna i record con match per nome
    for idx in name_match.index:
        if pd.notna(name_match.loc[idx, 'product_uuid_name']):
            joined_by_code.loc[joined_by_code.index[idx], 'product_uuid'] = name_match.loc[idx, 'product_uuid_name']
            # Copia altri campi se mancanti
            for col in ['prezzo_unitario', 'median_price', 'freq', 'prezzo_unitario_medio', 'data_primo_acquisto', 'data_ultimo_acquisto', 'note']:
                if pd.isna(joined_by_code.loc[joined_by_code.index[idx], col]):
                    joined_by_code.loc[joined_by_code.index[idx], col] = name_match.loc[idx, col + '_name']

# Genera UUID per prodotti rimasti senza
print("🆔 Generazione UUID per prodotti nuovi...")
still_no_uuid = joined_by_code['product_uuid'].isna()
new_uuid_count = still_no_uuid.sum()

for idx in joined_by_code[still_no_uuid].index:
    joined_by_code.loc[idx, 'product_uuid'] = str(uuid.uuid4())

print(f"🆕 UUID generati per prodotti nuovi: {new_uuid_count}")

# Pulisci colonne duplicate
final_cols = [
    'codice_norm', 'nome_prodotto', 'categoria', 'classe_prodotto', 'tipo_prodotto', 
    'specif', 'business_flag', 'technical_specs', 'fonte',
    'prezzo_unitario', 'median_price', 'freq', 'prezzo_unitario_medio',
    'data_primo_acquisto', 'data_ultimo_acquisto', 'note', 'product_uuid'
]

# Seleziona solo colonne finali (rimuovi duplicati)
result_df = joined_by_code[final_cols].copy()

# Salva file finale
result_df.to_csv('./data_exports/FINAL_PRODOTTI_COMPLETO.csv', sep=';', index=False)

print(f"✅ COMPLETATO! File finale: {len(result_df)} righe")
print(f"📊 Con product_uuid: {result_df['product_uuid'].notna().sum()}")
print("🎯 File salvato: ./data_exports/FINAL_PRODOTTI_COMPLETO.csv")
