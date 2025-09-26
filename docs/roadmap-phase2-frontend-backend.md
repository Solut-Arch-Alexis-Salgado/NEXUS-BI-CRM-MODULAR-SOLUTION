```markdown
# Nexus-CRM TSVapo — Roadmap Phase 2 (Frontend & Backend)

**Data:** 2025-09-26  
**Owner:** Ivan Cernetti (CEO, anche commerciale senior)  
**Contesto attuale:**  
- Frontend React+TS (Vite) avviabile in dev su `http://localhost:5173`.  
- Backend FastAPI up su `http://localhost:8000`, con `/auth`, `/users/me`, `/contacts` funzionanti; **mancano** le rotte analytics/CRM (al momento il frontend usa fallback/mock client-side).  
- Sicurezza supply-chain: **blocco `npm scripts`** attivato e lockfile rigenerato in modo sicuro.

---

## Requisiti di business (aggiornati)

1. **Ruoli**
   - **Ivan Cernetti** è **CEO** e **commerciale senior**.  
     - Deve **accedere ai report** (permesso “supervisore/Backoffice”).  
     - Deve **poter creare lead** come un commerciale.
   - Ruoli presenti lato FE: `SALES_REP`, `SALES_MANAGER`, `BACKOFFICE`.  
     - Finché non usiamo RBAC dal backend, il FE abilita **“Nuovo lead”** anche per `BACKOFFICE`, così Ivan può operare.

2. **Contatti – Barra filtri**
   - Filtri rapidi in pagina **Contatti** per:  
     - **Cerca testo** (nome/cognome/email)  
     - **Regione**  
     - **Provincia**  
     - **Tag** (es. `LEAD`, `PROSPECT`, `NUOVI_CLIENTI`, `CLIENTI_FEDELI`, `RISCHIO`)
   - Oggi filtra **client-side**; appena pronte le API, i filtri vanno passati **server-side** (querystring).

3. **Azioni per ruolo**
   - **Sales Rep / Sales Manager / (temporaneamente anche) Backoffice** → pulsante **“Nuovo lead”**.
   - **Backoffice / CEO** → pulsante **“Report”** (placeholder ora, pagina/endpoint in arrivo).

---

## Stato frontend (deliverable presenti)

- `ContactsFilterBar.tsx` — barra filtri con `q`, `region`, `province`, `tag`.  
- `RoleGuard.tsx` — rendering condizionale per ruolo.  
- `LeadCreateModal.tsx` — modale “Nuovo lead” che chiama `POST /crm/leads` (stub ok).  
- `ContactsPage.tsx` — integra filtri + azioni per ruolo; filtra **client-side** finché le API non filtrano.

> **Nota sicurezza**: il FE continua a installare dipendenze con:
> ```bash
> npm config set ignore-scripts true
> npm ci --no-audit --fund=false
> ```
> e in Docker/CI idem.

---

## Lavori backend richiesti (prima iterazione con stub)

### A. Rotte CRM mancanti
1. `GET /crm/leads`  
   - **Query params**: `territory?`, `q?`, `stage?`, `ownerId?`, `tag?`, `from?`, `to?`  
   - **200**: `Lead[]` (id, title, amount, stage, ownerId, createdAt, updatedAt, tags[])
2. `POST /crm/leads`  
   - **Body**: `{ title: string; amount?: number; tags?: string[] }`  
   - **201**: `Lead` creato (stub = in-memory)
3. `GET /crm/orders`  
   - **Territory** + intervallo date per KPI (stub = array statico)
4. `GET /crm/accounts/snapshots`  
   - **Scope**: riepiloghi per dashboard (stub = array statico)

### B. Rotte Analytics mancanti
1. `GET /analytics/kpis`  
   - **Query**: `scope=analitico_full|contabile`, `territory?`, `segment?=top_clienti_90d`  
   - **200**: `{ ricavi: number; ordini: number; pezzi: number; aov: number }`
2. `GET /analytics/territory-performance`  
   - **200**: `[{ territorio, ricavi, ordini, pezzi, aov }]`
3. `GET /analytics/pipeline-summary`  
   - **200**: `{ to_do: number; in_progress: number; won: number; lost: number }`
4. `GET /analytics/pipeline-metrics`  
   - **200**: serie per grafici pipeline (stub)

> **Fase 1 (stub)**: risposte **deterministiche** o derivate da piccola fixture in memoria.  
> **Fase 2**: legare al DB Postgres via repo/service (senza cambiare le shape delle risposte).

### C. Sicurezza API
- Mantenere `OAuth2PasswordBearer` per `/users/me`, `/contacts`, `/crm/*`, `/analytics/*`.  
- In modalità stub: consentire ruoli “mockati” via header `X-Debug-Role` **solo in DEV** (non in PROD).

---

## Contratti FE ↔ BE (stabili)

### `GET /crm/contacts`
```ts
type Contact = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  ownerId: string;
  region?: string;   // opzionale ma preferibile
  province?: string; // opzionale ma preferibile
  tags?: string[];   // es. ["LEAD","CLIENTI_FEDELI"]
}

Query previste: q, region, province, tag, territory.

POST /crm/leads
// request
{ title: string; amount?: number; tags?: string[] }

// response 201
{
  id: string; title: string; amount?: number;
  stage: 'NEW'|'QUALIFY'|'WIN'|'LOST';
  ownerId: string; createdAt: string; tags?: string[];
}

GET /analytics/kpis
{ "ricavi": 123456, "ordini": 1480, "pezzi": 93420, "aov": 279 }

Piano di rilascio

BE stub rotte sopra in branch dedicato.

FE switch: passare i filtri al BE; mantenere fallback client-side se il BE ignora i parametri.

PR → test locale (curl + UI) → merge.

Hardening sicurezza: ignore-scripts anche in Dockerfile/CI.

Test rapidi (curl)
# login (form)
curl -s -X POST http://localhost:8000/auth/login \
  -H 'Content-Type: application/x-www-form-urlencoded' \
  -d 'username=admin@nexuscrm.dev&password=admin123'

# me
curl -s -H "Authorization: Bearer <TOKEN>" http://localhost:8000/users/me

# contatti filtrati
curl -s -H "Authorization: Bearer <TOKEN>" \
  "http://localhost:8000/contacts?q=giulia&region=Lombardia&province=MI&tag=CLIENTI_FEDELI"

# kpis
curl -s "http://localhost:8000/analytics/kpis?scope=analitico_full&territory=IVAN_CEO"

# nuovo lead
curl -s -X POST "http://localhost:8000/crm/leads" \
  -H "Content-Type: application/json" \
  -d '{"title":"Nuovo prospect Milano","amount":1200,"tags":["LEAD"]}'

Sicurezza supply-chain npm

Usare sempre:

npm config set ignore-scripts true
npm ci --no-audit --fund=false


Non eseguire postinstall/prepare di terze parti.

Lockfile in sync. In CI e Docker: stessa policy (ignore-scripts).

Facoltativo: npx @socketsecurity/cli . in sola lettura.

---