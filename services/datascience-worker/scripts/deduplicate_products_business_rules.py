import pandas as pd
import numpy as np
import uuid

print("BUSINESS RULE ENGINE - Deduplicazione Intelligente")

# Carica dati
df = pd.read_csv('/app/data_exports/DF_ARCHITETTURA_IBRIDA_PRODOTTI.csv', sep=';')
print(f"Records originali: {len(df)}")

# REGOLA 1: ESCLUDE RECORD NON-PRODOTTI
print("\nREGOLA 1: Filtraggio record non-prodotti")
exclude_patterns = ['spese', 'spedizione', 'contrassegno', 'adm', 'sconto', 'coupon', 'commissione']
pattern = '|'.join(exclude_patterns)

# Identifica record da escludere
mask_exclude = df['nome_prodotto'].str.contains(pattern, case=False, na=False)
excluded_records = df[mask_exclude]
df_products_only = df[~mask_exclude].copy()

print(f"Records esclusi (non-prodotti): {len(excluded_records)}")
print(f"Records prodotti puri: {len(df_products_only)}")

# REGOLA 2: CATEGORIZZAZIONE DUPLICATI
print("\nREGOLA 2: Categorizzazione duplicati")
duplicati = df_products_only[df_products_only.duplicated(subset=['product_uuid'], keep=False)].sort_values('product_uuid')

# Analizza per tipo
tipo_1 = []  # Stesso codice, nomi diversi
tipo_2_4 = []  # Prodotti diversi, stesso UUID

for product_uuid in duplicati['product_uuid'].unique():
    subset = duplicati[duplicati['product_uuid'] == product_uuid]
    
    # Controlla se hanno stesso codice_norm
    codici_unici = subset['codice_norm'].nunique()
    nomi_unici = subset['nome_prodotto'].nunique()
    
    if codici_unici == 1 and nomi_unici > 1:
        # TIPO 1: Stesso codice, nomi diversi
        tipo_1.append(product_uuid)
    else:
        # TIPO 2-4: Prodotti diversi
        tipo_2_4.append(product_uuid)

print(f"TIPO 1 (merge nome): {len(tipo_1)} UUID")
print(f"TIPO 2-4 (critico): {len(tipo_2_4)} UUID")

# REGOLA 3: RISOLUZIONE TIPO 1 (MERGE AUTOMATICO)
print("\nREGOLA 3: Risoluzione TIPO 1")
df_resolved = df_products_only.copy()

for product_uuid in tipo_1:
    subset = df_products_only[df_products_only['product_uuid'] == product_uuid]
    
    # Mantieni record con nome più lungo (più completo)
    idx_keep = subset['nome_prodotto'].str.len().idxmax()
    indices_to_drop = subset.index[subset.index != idx_keep]
    df_resolved = df_resolved.drop(indices_to_drop)

# REGOLA 4: RISOLUZIONE TIPO 2-4 (RIGENERAZIONE UUID)
print("\nREGOLA 4: Risoluzione TIPO 2-4")

for product_uuid in tipo_2_4:
    subset_indices = df_resolved[df_resolved['product_uuid'] == product_uuid].index
    
    # Mantieni il primo, rigenera UUID per gli altri
    for i, idx in enumerate(subset_indices[1:], 1):
        new_uuid = str(uuid.uuid4())
        df_resolved.at[idx, 'product_uuid'] = new_uuid
        print(f"UUID rigenerato per {df_resolved.at[idx, 'codice_norm']}: {new_uuid}")

# VERIFICA FINALE
print(f"\nVERIFICA FINALE:")
print(f"Records finali: {len(df_resolved)}")
print(f"UUID unici: {df_resolved['product_uuid'].nunique()}")
print(f"Duplicati rimanenti: {len(df_resolved) - df_resolved['product_uuid'].nunique()}")

# Salva risultato
df_resolved.to_csv('/app/data_exports/DF_ARCHITETTURA_PRODOTTI_DEDUPLICATED.csv', sep=';', index=False)
print("File salvato: DF_ARCHITETTURA_PRODOTTI_DEDUPLICATED.csv")

# Report dettagliato
with open('/app/data_exports/DEDUPLICATION_REPORT.txt', 'w') as f:
    f.write("REPORT DEDUPLICAZIONE BUSINESS RULES\n")
    f.write("=====================================\n\n")
    f.write(f"Records originali: {len(df)}\n")
    f.write(f"Records esclusi (non-prodotti): {len(excluded_records)}\n")
    f.write(f"Records prodotti finali: {len(df_resolved)}\n")
    f.write(f"TIPO 1 risolti (merge): {len(tipo_1)}\n")
    f.write(f"TIPO 2-4 risolti (nuovo UUID): {len(tipo_2_4)}\n")
    f.write(f"UUID unici finali: {df_resolved['product_uuid'].nunique()}\n")

print("Report salvato: DEDUPLICATION_REPORT.txt")
