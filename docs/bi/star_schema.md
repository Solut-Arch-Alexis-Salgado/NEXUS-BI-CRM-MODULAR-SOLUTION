# NEXUS-CRM — Star Schema (Fase 1 BI)
Versione: 1.0 • Modulo: BI Core

## Grain della Fact
Una riga = una riga di documento di vendita (prodotto × data × cliente).

```mermaid
erDiagram
    FACT_SALES ||--o{ DIM_DATE : "data"
    FACT_SALES }o--|| DIM_CUSTOMER : "customer_uuid"
    FACT_SALES }o--|| DIM_PRODUCT : "product_uuid"
    FACT_SALES }o--|| DIM_SEGMENT : "segment_key (opz)"

    FACT_SALES {
      string  customer_uuid
      string  product_uuid
      date    data
      int     quantita
      decimal imponibile  "2 decimali"
      string  periodo_dato  "Originale|Imputato"
      bool    _imponibile_calcolato  "storico: True"
      decimal _prezzo_unitario_medio_utilizzato
      int     anno
      int     mese
      int     trimestre
      int     semestre
      int     settimana_anno
      int     settimana_mese
      int     giorno_anno
    }

    DIM_CUSTOMER {
      string  customer_uuid PK
      string  cliente
      string  cap
      string  citta
      string  provincia
      string  regione
      string  email
      string  telefono
      string  tipo_cliente
      date    data_primo_ordine
      date    data_ultimo_ordine
    }

    DIM_PRODUCT {
      string  product_uuid PK
      string  codice_norm
      string  nome_prodotto
      string  categoria
      string  classe_prodotto
      string  tipo_prodotto           # NUOVO
      string  specif                  # NUOVO
      string  business_flag           # NUOVO
      jsonb   technical_specs         # NUOVO - CRITICO
      decimal prezzo_unitario
    }

    DIM_DATE {
      date    data PK
      int     anno
      int     mese
      int     trimestre
      int     semestre
      int     settimana_anno
      int     settimana_mese
      int     giorno_anno
      int     giorno_settimana
    }

    DIM_SEGMENT {
      string  segment_key PK  "es. customer_uuid|versione"
      string  rfm_class
      string  abc_xyz_class
      string  cluster
      string  segmento
      decimal clv
    }
