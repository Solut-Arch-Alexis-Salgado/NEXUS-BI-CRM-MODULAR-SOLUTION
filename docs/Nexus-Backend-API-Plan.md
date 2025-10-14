# Nexus CRM — Backend API Plan (Stub → Reale)

## Contesto
Servono endpoint per popolare le viste frontend: contatti filtrati, leads con pipeline e tappa “Conferma”, ordini rapidi, analytics (trend/top/mix), oltre a features avanzate (stagionalità, cohort) e recommendation.

---

## Modello dati (sintesi)
- **Contacts** (già esistente): `id`, `firstName`, `lastName`, `email`, `phone`, `company`, `region`, `province`, `tags[]`, `rfm_segment?`, `cluster_clienti?`, `cluster_prodotti?`, `ownerId`, `isActive`
- **Leads**: `id`, `contactId`, `ownerId`, `title`, `value`, `stage` (`QUALIFY` | `NEGOTIATE` | `CONFIRM` | `WON` | `LOST`), `notes`, `territory`, `events[]` (customer-journey: `type`, `channel`, `at`, `note`), `createdAt`, `updatedAt`
- **Quick Orders (pull)**: `id`, `customerId`, `items[] (productId, qty, unitPrice)`, `status` (`PROPOSED` | `CONFIRMED` | `FULFILLED` | `CANCELLED`), `events[]`, `createdAt`, `updatedAt`
- **Analytics (read-only)**: derivate da FACT_SALES con DIM_PRODUCT, DIM_CUSTOMER, DIM_DATE

---

## Sicurezza / AuthZ
- OAuth2 password flow come attuale.
- Scoping per `ownerId` e `territory` (le query restituiscono *solo dati dell’utente* salvo ruolo supervisor).
- Ivan (role `BACKOFFICE`) = supervisor: vede *tutti i territori*.

---

## Endpoints — prima **STUB**, poi reali

### 1) Contacts (filtri server-side)
`GET /crm/contacts`
- **Query**:  
  `q?` (testo libero su nome/email/azienda),  
  `region?`, `province?`, `tag?`, `rfm?`, `clusterClienti?`, `clusterProdotti?`, `ownerId?`, `limit?`, `offset?`
- **Auth**: utente vede solo i propri contatti (tranne supervisor).
- **Risposta**: `{ items: Contact[], total: number }`

### 2) Leads
`GET /crm/leads?stage?&territory?&ownerId?&limit?&offset?`  
`POST /crm/leads` (solo da contatti esistenti dell’owner)  
`GET /crm/leads/{id}`  
`PUT /crm/leads/{id}` (modifica stage, value, notes)  
`POST /crm/leads/{id}/events` (append evento customer-journey)

- **Vincoli**:
  - POST: `contactId` deve appartenere all’owner corrente (o supervisor).
  - Transizioni stage consentite: QUALIFY↔NEGOTIATE↔**CONFIRM**→WON/LOST (una volta in WON/LOST si chiude).

### 3) Quick Orders (pull)
`GET /crm/orders?status?&customerId?&range?`  
`POST /crm/orders`  
`GET /crm/orders/{id}`  
`PUT /crm/orders/{id}` (cambio status, note)  
`POST /crm/orders/{id}/events`

- **Fasi**: `PROPOSED → CONFIRMED → FULFILLED` (o `CANCELLED`)

### 4) Analytics
- `GET /analytics/kpis?territory?&range=30d|90d|365d`  
  **Risposta**: `{ revenue, units, orders, aov, deltaYoY?, deltaPrev? }`
- `GET /analytics/top-customers?territory?&range?&limit=10`
- `GET /analytics/top-products?territory?&range?&limit=10`
- `GET /analytics/mix?territory?&range?` (percentuale per categoria)
- `GET /analytics/trend?territory?&range?&granularity=week|month`
- `GET /analytics/seasonality?territory?&granularity=month` (confronto YOY)
- `GET /analytics/cohort?territory?&metric=revenue|orders`  
  **Risposta**: matrice `cohort_month × months_since_first_purchase → value`

### 5) Recommendation (fase R&D)
- `GET /reco/next-best-products?customerId&limit=5`
  - **MVP**: similarità coseno su matrice cliente×prodotto (da righe vendite), fallback top di categoria del cliente.
  - **Fase 2**: market-basket (association rules) o ALS.

### [2025-10-07] Archive outcomes & reasons
- **Outcome supportati**: `success`, `negative`.
- **Validazione motivazioni**: il server verifica che la `reason` sia ammessa per lo stage/destinazione selezionati.
- **Journal obbligatorio**: ogni scelta della motivazione genera un evento `archive_reason_selected` nel Journal.

---

## STUB: strategia
- Directory `app/stubs/` con JSON deterministici (fixtures) per ogni endpoint.
- Router FastAPI legge dai JSON e risponde; shape definitivo già allineato al frontend.
- Feature flag env: `STUB_MODE=true` → usa stubs; altrimenti esegue query reali.

---

## Reale: strategia di query
- **FACT_SALES** con `imponibile`, `qty`, `order_id`, `date_id`, `product_id`, `customer_id`, `territory`.
- Join con **DIM_DATE** (finestra temporale), **DIM_PRODUCT** (categoria), **DIM_CUSTOMER** (regione, provincia, segmenti).
- KPI: SUM(imponibile), SUM(qty), COUNT(DISTINCT order_id), AOV = SUM(imponibile)/COUNT(DISTINCT order_id)
- Trend: GROUP BY `month(date)`/`week(date)`
- Top: ORDER BY metric DESC LIMIT :n
- Seasonality: raggruppa per `month_of_year` e confronta YOY
- Cohort: prima data acquisto per customer → bucket, poi somma per months_since

---

## Accettazione (E2E)
- Frontend mostra dati completi con `STUB_MODE=true`.
- Disattivando lo stub, i grafici coincidono (entro tolleranza) con le query DB su stessa finestra e territorio.
- Regole di visibilità (owner/supervisor) rispettate su contatti/leads/orders.

---

## Sicurezza & CI
- Python deps pin con hash; **no script** non necessari.
- Job lint+tests; contract tests OpenAPI (schemi coerenti con FE).
