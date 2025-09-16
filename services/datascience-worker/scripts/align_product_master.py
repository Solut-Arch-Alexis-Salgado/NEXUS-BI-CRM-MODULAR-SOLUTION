# services/datascience-worker/scripts/align_product_master.py
# Script semplice per allineare master prodotti - Step by Step

import pandas as pd
import numpy as np

def step1_load_and_inspect():
    """Step 1: Carica e ispeziona i due file"""
    print("=== STEP 1: CARICAMENTO E ISPEZIONE ===")
    
    # Carica architettura ufficiale
    arch = pd.read_csv('/app/data_sources/ARCHITETTURA_FINALE_PRODOTTI.csv')
    print(f"ARCHITETTURA: {len(arch)} righe")
    print("Colonne ARCHITETTURA:")
    for i, col in enumerate(arch.columns):
        print(f"  {i+1}. {col}")
    
    # Carica master attuale
    master = pd.read_csv('/app/data_exports/MASTER_ANAGRAFICA_PRODOTTI.csv', sep=';')
    print(f"\nMASTER: {len(master)} righe")
    print("Colonne MASTER:")
    for i, col in enumerate(master.columns):
        print(f"  {i+1}. {col}")
    
    return arch, master

def step2_analyze_categories():
    """Step 2: Analizza categorie nei due file"""
    print("\n=== STEP 2: ANALISI CATEGORIE ===")
    
    arch, master = step1_load_and_inspect()
    
    print("\nCategorie in ARCHITETTURA:")
    if 'Categoria' in arch.columns:
        arch_cats = arch['Categoria'].value_counts()
        for cat, count in arch_cats.items():
            print(f"  {cat}: {count}")
    
    print("\nCategorie in MASTER:")
    if 'categoria' in master.columns:
        master_cats = master['categoria'].value_counts()
        for cat, count in master_cats.items():
            print(f"  {cat}: {count}")
    
    return arch, master

def step3_create_mapping():
    """Step 3: Crea mapping tra i due file"""
    print("\n=== STEP 3: CREAZIONE MAPPING ===")
    
    arch, master = step2_analyze_categories()
    
    # Normalizza codici in architettura per matching
    arch_mapping = {}
    
    for _, row in arch.iterrows():
        # Prova diversi campi per il codice
        codice = None
        for col in ['Codice_Attualizzato', 'NUOVO CODICE', 'Codice_Prodotto']:
            if col in arch.columns and pd.notna(row[col]) and str(row[col]).strip():
                codice = str(row[col]).strip().upper()
                break
        
        if codice:
            arch_mapping[codice] = {
                'nome': row.get('Nome_Prodotto', ''),
                'categoria': row.get('Categoria', ''),
                'classe': row.get('Classe_Prodotto', ''),
                'tipo': row.get('TIPO', '')
            }
    
    print(f"Mapping creato per {len(arch_mapping)} prodotti da ARCHITETTURA")
    
    # Mostra alcuni esempi
    print("\nEsempi mapping (primi 5):")
    for i, (code, data) in enumerate(list(arch_mapping.items())[:5]):
        print(f"  {code}: {data['categoria']} - {data['classe']}")
    
    return arch, master, arch_mapping

def step4_align_master():
    """Step 4: Allinea master con architettura"""
    print("\n=== STEP 4: ALLINEAMENTO MASTER ===")
    
    arch, master, arch_mapping = step3_create_mapping()
    
    # Crea copia del master per modifiche
    master_aligned = master.copy()
    
    # Contatori
    updated = 0
    not_found = 0
    
    for idx, row in master_aligned.iterrows():
        codice_master = str(row['codice_norm']).strip().upper()
        
        if codice_master in arch_mapping:
            # Trovato match - aggiorna categorie
            arch_data = arch_mapping[codice_master]
            
            master_aligned.loc[idx, 'categoria'] = arch_data['categoria']
            master_aligned.loc[idx, 'classe_prodotto'] = arch_data['classe']
            
            # Aggiorna nome se migliore
            if arch_data['nome'] and len(arch_data['nome']) > 5:
                master_aligned.loc[idx, 'nome_prodotto'] = arch_data['nome']
            
            updated += 1
        else:
            not_found += 1
    
    print(f"Prodotti aggiornati: {updated}")
    print(f"Prodotti non trovati in ARCHITETTURA: {not_found}")
    
    return master_aligned

def step5_save_results():
    """Step 5: Salva risultati"""
    print("\n=== STEP 5: SALVATAGGIO ===")
    
    master_aligned = step4_align_master()
    
    # Salva master allineato
    output_path = '/app/data_exports/MASTER_ANAGRAFICA_PRODOTTI_ALIGNED.csv'
    master_aligned.to_csv(output_path, sep=';', index=False, encoding='utf-8-sig')
    print(f"Master allineato salvato: {output_path}")
    
    # Mostra categorie finali
    print("\nCategorie finali nel master allineato:")
    final_cats = master_aligned['categoria'].value_counts()
    for cat, count in final_cats.items():
        print(f"  {cat}: {count}")
    
    return master_aligned

# Esegui tutti gli step
if __name__ == "__main__":
    try:
        result = step5_save_results()
        print(f"\n✅ ALLINEAMENTO COMPLETATO")
        print(f"Master allineato con {len(result)} prodotti")
    except Exception as e:
        print(f"❌ ERRORE: {e}")
        import traceback
        traceback.print_exc()