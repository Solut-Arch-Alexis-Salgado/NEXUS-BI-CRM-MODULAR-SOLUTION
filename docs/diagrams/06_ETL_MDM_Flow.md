# Diagramma di Flusso della Pipeline ETL/MDM

Questo diagramma descrive in dettaglio le fasi eseguite dallo script `run_etl.py` all'interno del `datascience-worker`.

```mermaid
graph LR
    subgraph "Fase 1: Extract"
        A["File CSV (data_sources)"] --> B{robust_csv_reader};
        B --> C["DataFrame in Memoria"];
    end

    subgraph "Fase 2: Transform (MDM)"
        C --> D{Creazione Mappa UUID};
        D --> E["Applicazione UUID a tutti i DF"];
        E --> F["Separazione Vendite/Costi"];
        F --> G["Arricchimento & Join"];
        G --> H["Pulizia Colonne Finali"];
    end

    subgraph "Fase 3: Load"
        H --> I["Golden Record (.csv)"];
        H --> J["File Satellite Sincronizzati (.csv)"];
        I & J --> K[Volume 'data_exports'];
    end