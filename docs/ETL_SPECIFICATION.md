# 📄 ETL Specification: Dal Dato Grezzo al Golden Record

**Versione:** 2.1
**Ultimo Aggiornamento:** 1 settembre 2025

## 1. Obiettivo

L'obiettivo di questo processo ETL è trasformare dati grezzi e operativi in due report finali e puliti: `CEO_Report_Vendite.csv` per le analisi di business e `ADMIN_Report_Vendite_Completo.csv` per la riconciliazione. Il processo crea un **Golden Record** delle vendite e un **Master Record** dei clienti.

## 2. Fonti Dati (Extract)

| Tipo | File Sorgente | Ruolo |
| :--- | :--- | :--- |
| **Dati di Vendita** | `01_raw_sales_export`, `03_historical_sales` | Input primario del processo. |
| **Anagrafica Prodotti** | `05_master_product_catalog` | Fonte per il Master Product Record. |
| **Anagrafica Clienti** | `04_master_client_anagraphics` | Fonte per il Master Customer Record. |
| **Dati Analitici** | `02_crm_client_segments` | Arricchimento con segmenti RFM, CLV. |

## 3. Logiche di Trasformazione (Transform)

Il processo è orchestrato dallo script `run_etl.py` e segue questi passaggi chiave, come dettagliato in `ETL_MDM_PROCESS_DEFINITION.md`:

1.  **Pulizia e Standardizzazione Iniziale:** Normalizzazione dei dati e conversione dei tipi (es. `Imponibile` a float).
2.  **Master Data Management (MDM):** Creazione di un'anagrafica clienti unificata (Master Customer Record) con `customer_uuid` univoci.
3.  **Arricchimento e Unificazione (JOINs):**
    * **Clienti:** Il `customer_uuid` viene propagato a tutte le transazioni di vendita.
    * **Prodotti:** Le vendite vengono unite con l'anagrafica prodotti tramite `Codice` per aggiungere il `product_uuid` (`Codice_Attualizzato`).
    * **Segmenti Analitici:** I dati di vendita vengono arricchiti con i dati RFM e CLV.
4.  **Feature Engineering:** Creazione di feature temporali (Anno, Mese, Settimana).
5.  **Segregazione Dati:** Separazione del dataframe finale in `CEO_Report_Vendite` (solo prodotti) e `ADMIN_Report_Vendite_Completo` (tutto).

## 4. Struttura dei Dati di Output (Load)

Il processo genera gli artefatti finali le cui specifiche sono definite in `docs/data_schema.yml`:
1.  **`CEO_Report_Vendite.csv`:** Il Golden Record per le analisi di business.
2.  **`ADMIN_Report_Vendite_Completo.csv`:** Il report completo per l'amministrazione.
3.  **`MASTER_Anagrafica_Clienti.csv`:** L'anagrafica clienti aggiornata e arricchita.