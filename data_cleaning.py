import pandas as pd
import numpy as np

print("🧹 Inizio Data Cleaning basato su risultati VAP...")

# Carica dati vendite
df = pd.read_csv('/app/data_exports/DF_VENDITE_RECENTI.csv', sep=';')
print(f"📊 Dati originali: {len(df)} righe")

print("\n🔍 ANOMALIE RILEVATE:")
print(f"Quantità - Max: {df['quantita'].max()}, Mediana: {df['quantita'].median()}")
print(f"Imponibile - Min: {df['imponibile'].min()}, Negativi: {(df['imponibile'] < 0).sum()}")

# 1. CORREZIONE VALORI NEGATIVI IMPONIBILE
negative_records = df[df['imponibile'] < 0]
print(f"\n❌ Imponibili negativi trovati: {len(negative_records)}")
if len(negative_records) > 0:
    print("Prime 5 righe anomale:")
    print(negative_records[['cliente', 'nome', 'quantita', 'imponibile']].head())
    
    # Opzione A: Imposta a 0
    # df.loc[df['imponibile'] < 0, 'imponibile'] = 0
    
    # Opzione B: Prendi valore assoluto (potrebbero essere resi)
    df['imponibile'] = df['imponibile'].abs()
    print("✅ Corretti imponibili negativi con valore assoluto")

# 2. OUTLIER QUANTITÀ - Winsorizzazione al 99°
q99 = df['quantita'].quantile(0.99)
q95 = df['quantita'].quantile(0.95)
outliers_99 = (df['quantita'] > q99).sum()
outliers_95 = (df['quantita'] > q95).sum()

print(f"\n📈 OUTLIERS QUANTITÀ:")
print(f"95° percentile: {q95:.1f} - Records sopra: {outliers_95}")
print(f"99° percentile: {q99:.1f} - Records sopra: {outliers_99}")

# Winsorizzazione al 99°
df_clean = df.copy()
df_clean.loc[df_clean['quantita'] > q99, 'quantita'] = q99
print(f"✅ Quantità cappate al 99° percentile ({q99:.1f})")

# 3. CREAZIONE VARIABILI TRASFORMATE PER MODELING
df_clean['quantita_log'] = np.log1p(df_clean['quantita'])
df_clean['imponibile_log'] = np.log1p(df_clean['imponibile'])

print("\n📊 STATISTICHE POST-CLEANING:")
print(f"Quantità - Media: {df_clean['quantita'].mean():.2f}, Max: {df_clean['quantita'].max()}")
print(f"Imponibile - Min: {df_clean['imponibile'].min():.2f}, Negativi: {(df_clean['imponibile'] < 0).sum()}")

# 4. SALVA DATI PULITI
df_clean.to_csv('/app/data_exports/DF_VENDITE_RECENTI_CLEANED.csv', sep=';', index=False)
print(f"✅ Dati puliti salvati: DF_VENDITE_RECENTI_CLEANED.csv")

# 5. REPORT CLEANING
cleaning_report = {
    'records_originali': len(df),
    'imponibili_negativi_corretti': len(negative_records), 
    'quantita_outliers_cappati': outliers_99,
    'percentile_99_quantita': q99,
    'variabili_trasformate_aggiunte': ['quantita_log', 'imponibile_log']
}

print(f"\n📋 REPORT CLEANING COMPLETATO:")
for key, value in cleaning_report.items():
    print(f"  {key}: {value}")

