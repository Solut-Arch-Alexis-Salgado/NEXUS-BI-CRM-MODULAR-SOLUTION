# Specifica del Processo ETL & Master Data Management (MDM)

**Versione:** 2.0
**Data:** 1 settembre 2025
**Scopo:** Questo documento è il metadato guida ("Single Source of Truth") per il processo di trasformazione dei dati. Ogni script o agente AI deve aderire scrupolosamente a questa logica.

---

## Architettura del Processo

Il processo è una pipeline sequenziale in **7 FASI** progettata per trasformare dati grezzi in output puliti, unificati, arricchiti e pronti per l'analisi.

---

### **FASE 1: Ingestione e Standardizzazione**

1.  **1.1 Identificazione Dinamica dell'Intestazione:** Lo script deve leggere ogni file CSV sorgente e identificare programmaticamente la riga di intestazione corretta, scartando eventuali metadati o righe vuote.
2.  **1.2 Pulizia e Normalizzazione dei Dati:**
    * **Case Unification:** Tutti i dati testuali (nomi clienti, indirizzi) devono essere normalizzati in un formato consistente (es. prima lettera maiuscola).
    * **Address Cleaning:** La colonna "Indirizzo" deve essere processata per standardizzare formati diversi.
    * **Data Type Preservation:** La colonna `CAP` deve essere trattata esplicitamente come **stringa** per preservare gli zeri iniziali.
    * **Pulizia Valuta:** Le colonne numeriche (es. `imponibile`) devono essere pulite da simboli di valuta (es. "EUR") e convertite in tipo `float`.

---

### **FASE 2: Consolidamento Clienti e MDM**

Questa fase crea il Master Customer Record.

1.  **2.1 Estrazione Clienti Unici Totali:** Lo script deve creare una lista di clienti unici aggregando da **tutte le fonti rilevanti** (`01_raw_sales_export.csv`, `03_historical_sales.csv`, `04_master_client_anagraphics.csv`).
2.  **2.2 Consolidamento e Assegnazione UUID:** A ogni cliente unico in questa lista aggregata, deve essere assegnato un **`customer_uuid`** univoco e permanente. La colonna `customer_uuid` sarà usata come chiave primaria.
3.  **2.3 Calcolo Date Ordini (Primo/Ultimo):** Utilizzando l'intero storico vendite (`01` e `03`), lo script deve calcolare per ogni `customer_uuid` la `Data Primo Ordine` e la `Data Ultimo Ordine`.
4.  **2.4 Arricchimento del Master Clienti:** L'anagrafica master (`04_master_client_anagraphics.csv`) viene aggiornata:
    * I clienti non presenti vengono **aggiunti**.
    * Vengono aggiunte le colonne `customer_uuid`, `Data Primo Ordine` e `Data Ultimo Ordine`.

---

### **FASE 3: Arricchimento Dati Prodotti**

1.  **3.1 Unificazione Anagrafica Prodotti:** Lo script processa il file `05_master_product_catalog.csv`.
2.  **3.2 Definizione `product_uuid`:** Si stabilisce che:
    * La colonna `Codice` è la chiave di join (il codice prodotto presente nelle vendite).
    * La colonna `Codice_Attualizzato` funge da **`product_uuid`**, ovvero l'identificativo univoco e pulito del prodotto.
3.  **3.3 Creazione Master Prodotti:** Si genera un'anagrafica prodotti pulita che mappa ogni `Codice` al suo `product_uuid`.

---

### **FASE 4: Back-Propagation dei Dati Master**

1.  **4.1 Aggiornamento Dati di Vendita:** Lo script deve ciclare nuovamente sui dataframe delle vendite (`01` e `03`) e arricchirli:
    * **Aggiunta `customer_uuid`:** Aggiunge la colonna `customer_uuid` a ogni riga, associandola al cliente corretto.
    * **Aggiunta `product_uuid`:** Aggiunge la colonna `product_uuid` a ogni riga, facendo il join tramite il `Codice` prodotto.
    * **Aggiunta Segmenti Analitici:** Arricchisce ulteriormente unendo i dati con `02_crm_client_segments.csv` tramite `customer_uuid`.

---

### **FASE 5: Feature Engineering**

Sui dati di vendita, ora completamente arricchiti, si creano nuove feature per l'analisi.

1.  **5.1 Creazione Feature Temporali:** Dalla colonna della data documento, vengono create nuove colonne: `Anno`, `Mese`, `Settimana`, `Giorno_Settimana`.

---

### **FASE 6: Segregazione dei Dati**

**Solo dopo** che tutte le fasi precedenti sono state completate:

1.  **6.1 Creazione `CEO_Report_Vendite.csv`:** Lo script deve filtrare il dataframe delle vendite attuali (`01`), **rimuovendo** le righe identificate come costi o imposte (logica da definire, es. basata su `codice_prodotto`).
2.  **6.2 Creazione `ADMIN_Report_Vendite_Completo.csv`:** Lo script deve usare il dataframe delle vendite attuali (`01`) **senza rimuovere alcuna riga**.

---

### **FASE 7: Applicazione dello Schema Finale**

Come ultimo passo, per ogni dataframe creato, lo script deve **eliminare tutte le colonne non necessarie** e **rinominare le restanti** per aderire esattamente agli schemi definiti nel file `docs/data_schema.yml`.