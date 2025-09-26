```markdown
# Codex Task Brief — Phase 2 (Contacts Filters + Backend API Stubs)

Repository: **AlexMechis73/nexus-modular-crm**

## GOAL
Completare la Phase 2:
- **Frontend**: rifinire barra filtri in Contatti e azioni per ruolo (Ivan = Backoffice/CEO ma anche commerciale senior → può creare lead).
- **Backend (FastAPI)**: implementare le API mancanti con **stub sicuri** che rispettino i contratti in `docs/roadmap-phase2-frontend-backend.md`.

## SECURITY (OBBLIGATORIA)
Usa SEMPRE:
npm ci --ignore-scripts --no-audit --fund=false

markdown
Copiar código
In Docker/CI imposta `npm config set ignore-scripts true`.  
Non introdurre nuove dipendenze senza motivazione. Mantieni lockfile in sync.

## WORKFLOW RICHIESTO
1. **Leggi** `docs/roadmap-phase2-frontend-backend.md` e l’albero del repo.
2. **Stampa un PLAN** sintetico: tasks, file da toccare, test steps (curl/URL).
3. **Crea branch** `feat/api-stubs-and-filters`.
4. **Backend**:
   - Aggiungi rotte:
     - `/crm/leads` **GET/POST**
     - `/crm/orders` **GET**
     - `/crm/accounts/snapshots` **GET**
     - `/analytics/kpis` **GET**
     - `/analytics/territory-performance` **GET**
     - `/analytics/pipeline-summary` **GET**
     - `/analytics/pipeline-metrics` **GET**
   - Implementa **stub in-memory** gated da `STUB_MODE=true` (default in dev).
   - Mantieni `OAuth2PasswordBearer`. In DEV consenti header `X-Debug-Role` per emulare ruoli; disabilitalo in PROD.
   - OpenAPI deve includere le nuove rotte.
5. **Frontend**:
   - `getContacts(params)` invia `q, region, province, tag, territory` come query.  
   - Mantieni filtro client-side come fallback se il BE non filtra.  
   - Mostra **“Nuovo lead”** per `SALES_REP`, `SALES_MANAGER` **e** `BACKOFFICE`.
6. **Tests**:
   - Smoke test FastAPI: `/analytics/kpis` → 200.  
   - Verifica manuale con `curl` (comandi in roadmap).
7. **PR**:
   - Titolo: **“Phase 2: Contacts filters + Backend API stubs (secure npm settings)”**  
   - Descrizione: riepilogo, rischi, istruzioni test (curl + URL FE).

## SUCCESS CRITERIA
- `docker compose up -d` funziona.  
- Curl della roadmap tornano **200** e shape corrette.  
- In FE: barra filtri manda query params; “Nuovo lead” invia a `/crm/leads`.  
- Nessuno script npm eseguito; build riproducibile; CI verde.

## OUTPUT ATTESO ALL’AVVIO
**Stampa SOLO il PLAN** per approvazione, poi procedi con i commit sul branch creato.