# 📄 ETL Specification: Dal Dato Grezzo al Golden Record

**Versione:** 2.0
**Ultimo Aggiornamento:** 29 agosto 2025

## 1. Obiettivo

L'obiettivo di questo processo ETL è trasformare il dato grezzo operativo (`export 30-07-2025...`) in due data model finali e puliti: `DF_VENDITE_NETTE_CONSOLIDATO` per le analisi di business e `DF_COSTI_E_IMPOSTE_ARCHIVIATO` per la riconciliazione. Questo processo crea il nostro **Golden Record** unificato.

## 2. Fonti Dati (Extract)

| Tipo | File Sorgente | Ruolo |
| :--- | :--- | :--- |
| **Dato Grezzo** | `export 30-07-2025 14-27-33.xls.xlsx` | Input primario del processo. |
| **Anagrafica Prodotti** | `Consolidato_Info_Prodotto.xlsx - Sheet1.csv` | Arricchimento gerarchia prodotti. |
| **Anagrafica Clienti** | `DB_Clienti_AnagrGeoClusterSegm_2025.xlsx` | Creazione del Master Customer Record. |
| **Dati Analitici** | `Brevo_UpLoad_CRM_DBCompleto_CONTATTI_TSvapo...` | Arricchimento con segmenti RFM, CLV. |
| **Validazione** | `Row_Data_OrdiniVendite_2º_Sem_2024` | Benchmark per validare le trasformazioni. |

## 3. Logiche di Trasformazione (Transform)

Il processo è orchestrato dallo script `run_etl.py` e segue questi passaggi:

1.  **Pulizia Iniziale:**
    * Rimozione delle colonne non pertinenti (es. dati fiscali non aggregati).
    * Separazione del dataframe grezzo in **DF_VENDITE_NETTE** (solo prodotti) e **DF_COSTI_E_IMPOSTE** (spese, ADM, etc.).
2.  **Arricchimento e Unificazione (JOINs):**
    * **Prodotti:** `DF_VENDITE_NETTE` viene unito con l'anagrafica prodotti tramite `Codice prodotto`.
    * **Clienti (Master Record):** `DF_VENDITE_NETTE` viene unito con l'anagrafica clienti, utilizzando logiche avanzate (es. fuzzy matching, "Regola del CAP") per risolvere le discrepanze e associare ogni transazione al cliente unificato corretto.
    * **Segmenti Analitici:** Il dataframe risultante viene ulteriormente arricchito con i dati RFM e CLV.
3.  **Feature Engineering:**
    * Creazione di feature temporali (Anno, Mese, Settimana).
    * Standardizzazione e casting dei tipi di dato (es. `Imponibile` a float).

## 4. Struttura dei Dati di Output (Load)

Il processo genera due artefatti principali, le cui specifiche sono definite nel `DATA_DICTIONARY.md`:
1.  **DF_VENDITE_NETTE_CONSOLIDATO:** Il Golden Record per le analisi.
2.  **DF_COSTI_E_IMPOSTE_ARCHIVIATO:** Lo storico per analisi finanziarie.