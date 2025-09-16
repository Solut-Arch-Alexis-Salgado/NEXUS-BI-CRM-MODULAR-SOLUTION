#!/bin/bash

echo "🚀 Inizio JOIN dei file CSV..."
TEMP_DIR="./temp_join"
mkdir -p "$TEMP_DIR"

echo "📋 Preparazione file MASTER..."
tail -n +2 ./data_exports/MASTER_ANAGRAFICA_PRODOTTI.csv | sort -t';' -k1,1 > "$TEMP_DIR/master_sorted.csv"

echo "📋 Preparazione file ARCHITETTURA..."
tail -n +2 ./data_exports/ARCHITETTURA_HYBRID_PROCESSED.csv | sort -t';' -k1,1 > "$TEMP_DIR/arch_sorted.csv"

echo "codice_norm;nome_prodotto;categoria;classe_prodotto;tipo_prodotto;specif;business_flag;technical_specs;fonte;prezzo_unitario;median_price;freq;prezzo_unitario_medio;data_primo_acquisto;data_ultimo_acquisto;note;fonte_master;product_uuid" > ./data_exports/FINAL_PRODOTTI_COMPLETO.csv

echo "🔗 JOIN per codice_norm..."
join -t';' -1 1 -2 1 -o 1.1,1.2,1.3,1.4,1.5,1.6,1.7,1.8,1.9,2.5,2.6,2.7,2.8,2.9,2.10,2.11,2.12,2.13 "$TEMP_DIR/arch_sorted.csv" "$TEMP_DIR/master_sorted.csv" >> ./data_exports/FINAL_PRODOTTI_COMPLETO.csv

echo "✅ JOIN completato!"
echo "📊 Righe nel file finale:"
wc -l ./data_exports/FINAL_PRODOTTI_COMPLETO.csv

rm -rf "$TEMP_DIR"
