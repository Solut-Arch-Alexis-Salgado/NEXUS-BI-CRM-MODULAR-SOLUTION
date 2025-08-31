# Specifica del Processo ETL & Master Data Management (MDM)

**Versione:** 1.1
**Data:** 30 agosto 2025
**Scopo:** Questo documento è il metadato guida ("Single Source of Truth") per il processo di trasformazione dei dati grezzi. Ogni script o agente AI deve aderire a questa logica.

---

## Architettura del Processo

Il processo è una pipeline sequenziale in 5 fasi progettata per trasformare dati grezzi e disconnessi in output puliti, unificati e pronti per l'analisi, con un'anagrafica clienti master gestita attivamente.

---

### **FASE 1: Ingestione e Standardizzazione**

1.  **1.1 Identificazione Dinamica dell'Intestazione:** Lo script deve leggere ogni file CSV sorgente e identificare programmaticamente la riga di intestazione corretta, scartando eventuali metadati o righe vuote all'inizio del file.

2.  **1.2 Pulizia e Normalizzazione dei Dati:**
    * **Case Unification:** Tutti i dati testuali (in particolare i nomi dei clienti e gli indirizzi) devono essere normalizzati in un formato consistente (es. prima lettera in maiuscolo e il resto in minuscolo).
    * **Address Cleaning:** La colonna "Indirizzo" deve essere processata da un algoritmo specifico per standardizzare formati diversi (es. "Via Roma 1" vs "V. Roma, 1") e correggere errori di digitazione.
    * **Data Type Preservation:** La colonna `CAP` deve essere trattata esplicitamente come **stringa** in tutte le fasi per preservare gli zeri iniziali.

---

### **FASE 2: Consolidamento Clienti e MDM (Cuore del Processo)**

Questa fase confronta i file `01_raw_sales_export.csv`, `03_historical_sales.csv` e `04_master_client_anagraphics.csv`.

1.  **2.1 Estrazione Clienti Unici Totali:** Lo script deve creare una lista di clienti unici aggregando i clienti da **tutte le fonti di vendita** (`01_raw_sales_export.csv` e `03_historical_sales.csv`) e dall'anagrafica master (`04_master_client_anagraphics.csv`).

2.  **2.2 Consolidamento e Assegnazione UUID:** A ogni cliente unico in questa lista aggregata, deve essere assegnato un **`customer_uuid`** univoco e permanente. La colonna `customer_uuid` deve essere sempre posizionata come **prima colonna** o immediatamente **prima della colonna del nome cliente**.

3.  **2.3 Calcolo Date Ordini (Primo/Ultimo):** Utilizzando l'intero storico vendite (`01` e `03`), lo script deve calcolare per ogni `customer_uuid` la `Data Primo Ordine` e la `Data Ultimo Ordine`.

4.  **2.4 Arricchimento del Master:** L'anagrafica master (`04_master_client_anagraphics.csv`) viene aggiornata:
    * I clienti non presenti vengono **aggiunti**.
    * Vengono aggiunte le colonne `customer_uuid`, `Data Primo Ordine` e `Data Ultimo Ordine`.

---

### **FASE 3: Back-Propagation dei Dati Master**

1.  **3.1 Aggiornamento Dati di Vendita:** Lo script deve ciclare nuovamente sui dataframe delle vendite (`01_raw_sales_export.csv` e `03_historical_sales.csv`) e:
    * Sostituire i nomi dei clienti duplicati con il nome consolidato.
    * Aggiungere la colonna `customer_uuid` a ogni riga, associandola al cliente corretto.

---

### **FASE 4: Segregazione dei Dati**

**Solo dopo** che tutte le fasi precedenti sono state completate:

1.  **4.1 Creazione `CEO_Report_Vendite.csv`:** Lo script deve filtrare il dataframe delle vendite attuali (`01`), **rimuovendo** le righe identificate come costi o imposte.

2.  **4.2 Creazione `ADMIN_Report_Vendite_Completo.csv`:** Lo script deve usare il dataframe delle vendite attuali (`01`) **senza rimuovere alcuna riga**.

---

### **FASE 5: Applicazione dello Schema Finale**

Come ultimo passo, per ogni dataframe creato, lo script deve **eliminare tutte le colonne non necessarie** e **rinominare le restanti** per aderire esattamente agli schemi definiti:
1.  **5.1 Schema CEO:** Per `CEO_Report_Vendite.csv`.
2.  **5.2 Schema Amministrazione:** Per `ADMIN_Report_Vendite_Completo.csv`.