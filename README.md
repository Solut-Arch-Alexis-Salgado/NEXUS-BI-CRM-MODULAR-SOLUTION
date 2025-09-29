# Nexus CRM – Piattaforma Modulare di Intelligence per le Vendite

Nexus CRM è una piattaforma CRM modulare, self-hosted e orientata ai dati, progettata per dare ai team vendita e marketing una visione a 360° dei clienti. L'architettura a microservizi, la pipeline ETL avanzata e il front-end analitico consentono di passare dai dati grezzi a decisioni operative in poche iterazioni.

## 🎯 Obiettivi di Prodotto
- **Hub unico cliente**: consolidare interazioni, lead, ordini e attività degli agenti in un'unica fonte attendibile (Single Source of Truth) descritta in `docs/PROJECT_OVERVIEW.md`.
- **Doppio flusso commerciale (Push & Pull)**: supportare sia l'azione proattiva degli agenti sia la gestione degli ordini inbound, mantenendo allineati processi e dati (vedi `docs/PROJECT_OVERVIEW.md` e `docs/diagrams/03_BPMN_Flows.md`).
- **Business Intelligence nativa**: generare KPI, dashboard e reportistica partendo dagli export della pipeline dati e dallo star schema analitico (`docs/bi/star_schema.md` e dashboard React in `services/frontend/src/pages/DashboardPage.tsx`).
- **Scalabilità modulare**: estendere progressivamente il sistema con moduli specializzati (es. pianificazione visite, ottimizzazione percorsi) mantenendo un'architettura container-ready (`docs/PROJECT_OVERVIEW.md`, `docs/diagrams/01_Architecture.md`).

## 🧱 Architettura a Microservizi
La soluzione è organizzata in servizi containerizzabili che comunicano tramite API REST e volumi condivisi, come descritto in `docker-compose.yml`.

- **Frontend React/Vite** (`services/frontend`): interfaccia dati-driven (dashboard, pipeline, quick order). Utilizza `VITE_API_URL` per indirizzare le chiamate Axios verso l'API core (`services/frontend/src/lib/api.ts`).
- **`crm-core-service` (FastAPI + Prisma)**: API JWT per utenti, contatti, lead, ordini, proposte, visite e interazioni; collega PostgreSQL tramite Prisma Python (`services/crm-core-service/main.py`, `services/crm-core-service/prisma/schema.prisma`).
- **`datascience-worker`**: esegue pipeline ETL/MDM, arricchimenti e validazioni generando i dataset BI allineati allo star schema. Supporta configurazione via variabili `NEXUS_*` (`services/datascience-worker/scripts/run_etl.py`, `services/datascience-worker/scripts/config.py`).
- **PostgreSQL 15**: database transazionale e analitico principale, condiviso fra API e worker tramite URL di connessione.

## 🗺️ Mappa Funzionalità ↔ Diagrammi
| Ambito | Funzionalità principali | Implementazione | Diagrammi di riferimento |
| --- | --- | --- | --- |
| Architettura | Frontend React (Vite), API FastAPI, worker ETL e database orchestrati con Docker. | `docker-compose.yml`, Dockerfile dei servizi. | `docs/diagrams/01_Architecture.md` (Panoramica infrastruttura v2). |
| Dominio CRM operativo | Gestione utenti, contatti con soft-delete, lead, ordini, righe ordine, proposte, visite e interazioni. | Prisma schema + API CRUD FastAPI. | `docs/diagrams/02_ERD.md` (ERD), `docs/diagrams/04_UML_Class.md` (Classi), `docs/diagrams/05_UML_Sequence.md` (creazione contatto). |
| Processi commerciali | Pipeline PUSH (nuovo lead → ordine) e PULL (ordine diretto con approvazione). | Endpoints di lead/order & pagine Kanban/Quick Order. | `docs/diagrams/03_BPMN_Flows.md` (BPMN Sales & Direct Order). |
| BI & Dashboard | KPI, pivot dinamica, performance territoriali, segmentazione clienti. | Hooks React Query + viste `DashboardPage`, dataset esportati. | `docs/bi/star_schema.md` (Star Schema BI). |
| Pipeline dati & governance | Ingest CSV, normalizzazione MDM, export golden record/satelliti, logging stato ETL. | `run_etl.py`, `config.py`, volumi `data_sources`/`data_exports`. | `docs/diagrams/06_ETL_MDM_Flow.md` (ETL/MDM Flow). |

## ⚙️ Setup Locale
### Prerequisiti
- Node.js ≥ 20 e npm.
- Python 3.10 (coerente con le immagini Docker).
- PostgreSQL 15 (locale o tramite Docker).
- Docker + Docker Compose (opzionale ma consigliato).

### 1. Clona il repository
```bash
git clone https://github.com/AlexMechis73/nexus-modular-crm.git
cd nexus-modular-crm
```

### 2. Configura database & Prisma
1. Avvia PostgreSQL (via Docker):
   ```bash
   docker compose up db -d
   ```
2. Esporta la variabile `DATABASE_URL` per API e Prisma (adatta credenziali se usi un'istanza diversa):
   ```bash
   export DATABASE_URL="postgresql://postgres:mysecretpassword@localhost:5432/nexus_crm"
   ```
3. Installazione e migrazioni Prisma:
   ```bash
   cd services/crm-core-service
   python -m venv .venv
   source .venv/bin/activate
   pip install -r requirements.txt
   prisma generate
   prisma migrate deploy
   ```

### 3. Avviare l'API core (FastAPI)
```bash
cd services/crm-core-service
source .venv/bin/activate
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```
L'API legge `DATABASE_URL` e fornisce autenticazione JWT + CRUD contatti/lead/ordini.

#### Modalità stub dell'API

- Esporta `STUB_MODE=true` per attivare i router stub basati sulle fixture JSON in `app/stubs/`.
- In modalità standard (`STUB_MODE` non impostata o `false`) vengono utilizzati i servizi e il database reali.

### Run in STUB_MODE (backend stub + frontend mock)

1. **Backend FastAPI**
   ```bash
   cd services/crm-core-service
   export STUB_MODE=true
   uvicorn main:app --reload --host 0.0.0.0 --port 8000
   ```
   Gli endpoint `/crm/*` e `/analytics/*` restituiscono i dataset JSON dalle fixture.
2. **Frontend React**
   ```bash
   cd services/frontend
   npm config set ignore-scripts true
   npm install --package-lock-only --no-audit --fund=false
   npm ci
   export VITE_USE_MOCK=true
   npm run dev -- --host 0.0.0.0 --port 5173
   ```
   Con `VITE_USE_MOCK=true` il client utilizza gli adapter mock locali, coerenti con le fixture del backend stub.

### Manual verification checklist

- Avvia il backend con `STUB_MODE=true` e verifica che `/crm/contacts` e `/analytics/kpis` rispondano 200 con i dataset stub.
- Con il frontend in `VITE_USE_MOCK=false`, usa la rubrica contatti per provare ricerca, filtri territoriali e facet (tag/RFM/cluster).
- Crea un lead da un contatto esistente, aggiorna note/timeline e porta lo stage su `CONFIRM` verificando la board pipeline.
- Visita la pagina Reports e cambia intervallo/territorio controllando trend, top clienti/prodotti e mix categorie.
- Apri Quick Order e verifica l'avanzamento DRAFT → CONFIRM → SUBMITTED con l'alert sui draft datati.

### 4. Frontend React/Vite
1. Configura l'ambiente:
   ```bash
   cd services/frontend
   npm config set ignore-scripts true
   npm install --package-lock-only --no-audit --fund=false
   npm ci
   ```
2. Crea un file `.env.local` (o esporta la variabile) per instradare le chiamate API:
   ```ini
   VITE_API_URL=http://localhost:8000
   ```
3. Avvia il dev server Vite:
   ```bash
   npm run dev -- --host 0.0.0.0 --port 5173
   ```

   💡 Setup rapido in modalità mock (usa il fallback API mock locale):
   ```bash
   npm config set ignore-scripts true && npm ci && echo "VITE_USE_MOCK=true" > .env.local && npm run dev
   ```
Script utili: `npm run build` per bundle production + type-check, `npm run lint` per ESLint.

#### Modalità mock del frontend

- Imposta `VITE_USE_MOCK=true` per utilizzare l'adapter mock e dataset di test.
- Lascia `VITE_USE_MOCK=false` (default) per interrogare le API reali puntate da `VITE_API_URL`.

### 5. Data Science Worker & Pipeline BI
1. Prepara l'ambiente Python:
   ```bash
   cd services/datascience-worker
   python -m venv .venv
   source .venv/bin/activate
   pip install -r requirements-data-science.txt
   ```
2. (Opzionale) Configura i path personalizzati:
   ```bash
   export NEXUS_BASE_DIR=$(pwd)/..
   export NEXUS_DATA_SOURCES=$NEXUS_BASE_DIR/data_sources
   export NEXUS_EXPORTS=$NEXUS_BASE_DIR/data_exports
   export NEXUS_DOCS=$NEXUS_BASE_DIR/docs
   ```
   In assenza di override i percorsi di default puntano alle cartelle del repository.
3. Posiziona i file CSV grezzi in `data_sources/` e lancia la pipeline:
   ```bash
   python scripts/run_etl.py
   ```
   Gli output puliti vengono salvati in `data_exports/` e il log in `scripts/etl_pipeline.log`.

## 🔄 Workflow di Sviluppo Consigliato
1. Avvia PostgreSQL (`docker compose up db -d`) e assicurati che le migrazioni Prisma siano aggiornate.
2. Lancia `uvicorn` con `--reload` per iterare rapidamente sulle API FastAPI.
3. Esegui `npm run dev` dal frontend e punta `VITE_API_URL` all'host corretto (localhost o container).
4. Se lavori su analytics, aggiorna gli input in `data_sources/` ed esegui la pipeline ETL; i dataset generati alimentano dashboard e pivot React Query.
5. Versiona le modifiche con Git e usa pull request per rilasciare nuove funzionalità modulari.

## ✅ Testing & Qualità
- **Frontend**: `npm run lint` per linting + `npm run build` per garantire che il bundle e i type-check TS completino senza errori.
- **API CRM**: esegui richieste di smoke test (es. registrazione/login, CRUD contatti) usando `curl` o strumenti tipo HTTPie dopo aver avviato `uvicorn`.
- **Pipeline dati**: `python scripts/run_data_validator.py` per verificare integrità e coerenza dei file esportati (richiede output della pipeline).
- Test automatizzati aggiuntivi non sono ancora presenti; includi i comandi sopra nel flusso di CI manuale fino all'introduzione di suite dedicate.

## 🐳 Docker & Deploy
1. **Avvio stack completo**
   ```bash
   docker compose build --no-cache
   docker compose up -d
   docker compose ps
   ```
   Il compose include database, API core, frontend Vite (porta `5173`) e worker ETL. Una volta in esecuzione apri
   [http://localhost:5173/login](http://localhost:5173/login) per autenticarti con gli utenti mock.

2. **Migrazioni & comandi dentro i container**
   ```bash
   docker compose exec crm-core-service prisma migrate deploy
   docker compose exec crm-core-service uvicorn main:app --host 0.0.0.0 --port 8000
   docker compose exec datascience-worker python scripts/run_etl.py
   ```

3. **Frontend + Docker**
   - In sviluppo: esegui Vite dall'host con `VITE_API_URL=http://localhost:8000` mentre lo stack gira in Docker.
   - In rete Docker: usa `VITE_API_URL=http://crm-core-service:8000` così il bundle interroga l'API tramite il bridge interno.
   - Esempio di container temporaneo per il frontend:
     ```bash
     cd services/frontend
     docker run --rm -it \
       -p 5173:5173 \
       -e VITE_API_URL=http://crm-core-service:8000 \
       -v $(pwd):/app \
       -w /app \
       node:20 bash -c "npm install && npm run dev -- --host 0.0.0.0 --port 5173"
     ```
   Per deploy production costruisci il bundle (`npm run build`) e servi la cartella `dist/` con un reverse proxy (es. Nginx) dietro all'API.

4. **Spegnimento**
   ```bash
   docker compose down
   ```

Con queste istruzioni puoi orchestrare rapidamente il CRM operativo, i flussi BI e il front-end analitico mantenendo allineati codice, dati e documentazione.