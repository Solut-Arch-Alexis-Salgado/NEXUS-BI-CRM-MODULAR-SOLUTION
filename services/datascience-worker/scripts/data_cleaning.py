# services/datascience-worker/scripts/data_cleaning.py
# Data Cleaning Avanzato per Dataset Vendite Recenti - Tracciabilità Completa per BI Enterprise

import pandas as pd
import numpy as np

print("🧹 Data Cleaning Completo - Tracciabilità Full per BI Enterprise...")

# Carica dati vendite
df = pd.read_csv('/app/data_exports/DF_VENDITE_RECENTI.csv', sep=';')
print(f"📊 Dati originali: {len(df)} righe")

# 1. IDENTIFICAZIONE E RIMOZIONE RECORD NON-VENDITA
print("\n🔍 IDENTIFICAZIONE RECORD NON-VENDITA:")

non_vendita_patterns = [
    'spese spedizione', 'spedizione', 'shipping',
    'contrassegno', 'contrassegn',
    'adm', 'amministrativ',
    'sconto', 'coupon', 'buono', 'voucher',
    'commissione', 'commissioni',
    'reso', 'rimborso',
    'tassa', 'imposta',
    'servizio'
]

pattern = '|'.join(non_vendita_patterns)
mask_non_vendita = df['nome'].str.contains(pattern, case=False, na=False)
non_vendita_records = df[mask_non_vendita]

print(f"❌ Record non-vendita identificati: {len(non_vendita_records)}")
if len(non_vendita_records) > 0:
    print("Tipi di record non-vendita trovati:")
    print(non_vendita_records['nome'].value_counts().head(10))

# Filtra solo le vendite reali
df_vendite = df[~mask_non_vendita].copy()
print(f"✅ Record vendita reali: {len(df_vendite)}")

# 2. ANALISI OUTLIERS - QUANTITÀ E IMPONIBILE
print(f"\n📈 ANALISI OUTLIERS COMPLETA:")

# Outliers Quantità
q99_qty = df_vendite['quantita'].quantile(0.99)
q95_qty = df_vendite['quantita'].quantile(0.95)
outliers_99_qty = (df_vendite['quantita'] > q99_qty).sum()
outliers_95_qty = (df_vendite['quantita'] > q95_qty).sum()

print(f"QUANTITÀ:")
print(f"  95° percentile: {q95_qty:.1f} - Records sopra: {outliers_95_qty}")
print(f"  99° percentile: {q99_qty:.1f} - Records sopra: {outliers_99_qty}")

# Outliers Imponibile  
q99_imp = df_vendite['imponibile'].quantile(0.99)
q95_imp = df_vendite['imponibile'].quantile(0.95)
outliers_99_imp = (df_vendite['imponibile'] > q99_imp).sum()
outliers_95_imp = (df_vendite['imponibile'] > q95_imp).sum()

print(f"IMPONIBILE:")
print(f"  95° percentile: {q95_imp:.2f} - Records sopra: {outliers_95_imp}")
print(f"  99° percentile: {q99_imp:.2f} - Records sopra: {outliers_99_imp}")

# 3. CREAZIONE DATASET CON TRACCIABILITÀ COMPLETA
df_clean = df_vendite.copy()

# TRACCIABILITÀ: Salva valori originali
df_clean['original_quantita'] = df_vendite['quantita']
df_clean['original_imponibile'] = df_vendite['imponibile']

# FLAGS BUSINESS: Identifica ordini high-value
df_clean['high_volume_order'] = df_vendite['quantita'] > q99_qty
df_clean['high_value_order'] = df_vendite['imponibile'] > q99_imp
df_clean['premium_customer_order'] = (df_vendite['quantita'] > q95_qty) | (df_vendite['imponibile'] > q95_imp)

# 4. NORMALIZZAZIONE PER MODELLI
print(f"\n🎯 APPLICAZIONE WINSORIZZAZIONE:")

# Winsorizzazione Quantità al 99°
df_clean.loc[df_clean['quantita'] > q99_qty, 'quantita'] = q99_qty
print(f"✅ Quantità cappate al 99° percentile ({q99_qty:.1f})")

# Winsorizzazione Imponibile al 99°  
df_clean.loc[df_clean['imponibile'] > q99_imp, 'imponibile'] = q99_imp
print(f"✅ Imponibili cappati al 99° percentile ({q99_imp:.2f})")

# 5. VARIABILI TRASFORMATE PER MODELING
df_clean['quantita_log'] = np.log1p(df_clean['quantita'])
df_clean['imponibile_log'] = np.log1p(df_clean['imponibile'])

# Variabili trasformate anche per valori originali (analisi business)
df_clean['original_quantita_log'] = np.log1p(df_clean['original_quantita'])
df_clean['original_imponibile_log'] = np.log1p(df_clean['original_imponibile'])

# 6. STATISTICHE COMPARATIVE
print(f"\n📊 STATISTICHE PRE/POST NORMALIZZAZIONE:")
print("QUANTITÀ:")
print(f"  Originale - Media: {df_clean['original_quantita'].mean():.2f}, Max: {df_clean['original_quantita'].max()}")
print(f"  Normalizzata - Media: {df_clean['quantita'].mean():.2f}, Max: {df_clean['quantita'].max()}")
print("IMPONIBILE:")  
print(f"  Originale - Media: {df_clean['original_imponibile'].mean():.2f}, Max: {df_clean['original_imponibile'].max():.2f}")
print(f"  Normalizzato - Media: {df_clean['imponibile'].mean():.2f}, Max: {df_clean['imponibile'].max():.2f}")

# 7. CUSTOMER SEGMENTATION METRICS
print(f"\n👑 CUSTOMER SEGMENTATION:")
print(f"  High Volume Orders: {df_clean['high_volume_order'].sum()} ({df_clean['high_volume_order'].mean()*100:.1f}%)")
print(f"  High Value Orders: {df_clean['high_value_order'].sum()} ({df_clean['high_value_order'].mean()*100:.1f}%)")
print(f"  Premium Orders: {df_clean['premium_customer_order'].sum()} ({df_clean['premium_customer_order'].mean()*100:.1f}%)")

# 8. SALVATAGGIO FILES
# File principale per BI
df_clean.to_csv('/app/data_exports/DF_VENDITE_RECENTI_CLEANED.csv', sep=';', index=False)
print(f"\n✅ Dataset principale salvato: DF_VENDITE_RECENTI_CLEANED.csv")

# File record non-vendita per reference
if len(non_vendita_records) > 0:
    non_vendita_records.to_csv('/app/data_exports/DF_RECORD_NON_VENDITA_FILTERED.csv', sep=';', index=False)
    print(f"📋 Record non-vendita salvati: DF_RECORD_NON_VENDITA_FILTERED.csv")

# File high-value orders per business analysis
high_value_orders = df_clean[df_clean['premium_customer_order']]
high_value_orders.to_csv('/app/data_exports/DF_HIGH_VALUE_ORDERS_ANALYSIS.csv', sep=';', index=False)
print(f"👑 High-value orders salvati: DF_HIGH_VALUE_ORDERS_ANALYSIS.csv ({len(high_value_orders)} records)")

# 9. REPORT FINALE DETTAGLIATO
cleaning_report = {
    'records_originali': len(df),
    'record_non_vendita_rimossi': len(non_vendita_records),
    'records_vendite_finali': len(df_clean),
    'quantita_outliers_cappati': outliers_99_qty,
    'imponibile_outliers_cappati': outliers_99_imp,
    'percentile_99_quantita': q99_qty,
    'percentile_99_imponibile': q99_imp,
    'high_volume_orders': df_clean['high_volume_order'].sum(),
    'high_value_orders': df_clean['high_value_order'].sum(),
    'riduzione_dataset_pct': f"{((len(df) - len(df_clean)) / len(df) * 100):.1f}%",
    'tracciabilità_completa': True
}

print(f"\n📋 REPORT CLEANING ENTERPRISE:")
for key, value in cleaning_report.items():
    print(f"  {key}: {value}")
    
print(f"\n🎯 COLONNE FINALI DATASET: {len(df_clean.columns)}")
print("Nuove colonne aggiunte:")
new_columns = ['original_quantita', 'original_imponibile', 'high_volume_order', 
               'high_value_order', 'premium_customer_order', 'quantita_log', 
               'imponibile_log', 'original_quantita_log', 'original_imponibile_log']
for col in new_columns:
    if col in df_clean.columns:
        print(f"  ✅ {col}")

print("\n🚀 DATA CLEANING ENTERPRISE COMPLETATO - READY PER BI & MODELING!")