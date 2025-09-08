# Nexus CRM – Piattaforma Modulare di Intelligence per le Vendite

Nexus CRM è un sistema CRM modulare, self-hosted e orientato ai dati, progettato per team di vendita e marketing. La sua architettura a microservizi e la pipeline di dati integrata lo rendono uno strumento potente per trasformare i dati grezzi in strategie di business efficaci.

## Documentazione BI (Fase 1)
- [Star Schema](docs/bi/star_schema.md)
- [Catalogo Metriche](docs/bi/metrics.yml)
- [Data Dictionary](docs/bi/data_dictionary.md)

##  Architektur

Il sistema è basato su un'architettura a microservizi containerizzata con Docker:

* **`crm-core-service`**: Un'API robusta basata su FastAPI che gestisce tutte le operazioni del CRM (utenti, contatti, ordini, etc.) e interagisce con il database principale.
* **`datascience-worker`**: Un servizio Python dedicato all'esecuzione di pipeline ETL (Extract, Transform, Load), analisi statistiche (VAP) e futuri task di Machine Learning. Opera in modo isolato per non impattare le performance dell'API principale.
* **`db`**: Un database PostgreSQL che funge da "Single Source of Truth" per tutti i dati operativi e analitici.

## 🚀 Tecnologie Principali

- **Backend API**: Python / FastAPI
- **Data Processing**: Python / Pandas
- **Database**: PostgreSQL + Prisma ORM
- **Containerizzazione**: Docker / Docker Compose

## 🛠️ Setup e Avvio Rapido

1.  **Clona il repository:**
    ```bash
    git clone [https://github.com/AlexMechis73/nexus-modular-crm.git](https://github.com/AlexMechis73/nexus-modular-crm.git)
    cd nexus-modular-crm
    ```

2.  **Avvia i servizi:**
    ```bash
    docker-compose up --build -d
    ```
    Questo comando costruirà le immagini e avvierà tutti i container in background.

## 🔬 Esecuzione della Pipeline Dati

Per processare i file CSV sorgente (che devono trovarsi nella cartella `data_sources`) e generare gli output puliti, esegui il seguente comando:

```bash
docker-compose exec datascience-worker python scripts/run_etl.py