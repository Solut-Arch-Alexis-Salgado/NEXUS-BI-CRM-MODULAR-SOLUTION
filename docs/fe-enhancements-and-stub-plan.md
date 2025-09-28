# FE Enhancements & BE Stub Plan (Roles update: Alex=Backoffice, Ivan=CEO)

## Scopo
- Ruoli demo aggiornati: **Alex = Backoffice**, **Ivan = CEO/Owner**.
- FE: filtri contatti, creazione lead da contatto, nuovo stage `CONFIRM`, timeline & reminder, quick-order mini-pipeline, report base.
- BE: stub coerenti alle fixture.

## Feature Flag
- FE: `VITE_USE_MOCK=true|false`
- BE: `STUB_MODE=true|false`

## Roadmap
### Fase A — Ruoli/utenti e privilegi
- Aggiungi `CEO` al type dei ruoli FE; superuser se `role in {'BACKOFFICE','CEO'}`.
- Aggiorna utenti demo (vedi patch nel prompt).

### Fase B — Mock Adapter (FE)
- Crea `services/frontend/src/lib/mock/` con provider conforme a `docs/fixtures-spec.md`.
- In `src/lib/api.ts`: se `import.meta.env.VITE_USE_MOCK==='true'` usa mock, altrimenti HTTP BE.

### Fase C — Contatti (filtri & ricerca)
- Pagina: `services/frontend/src/pages/ContactsPage.tsx`
- Componenti: `services/frontend/src/components/contacts/*`
- Hook stato con persistenza `localStorage`.
- Filtri: `q`, `region`, `province`, `tags[]`, `rfm.segment`, `clusters.clienti`, `clusters.prodotti`, `ownerId` (se necessario), `territory`. Paginazione, sort.

### Fase D — Leads / Pipeline
- Stage: `QUALIFY | DISCOVERY | NEGOTIATION | CONFIRM | WON | LOST`
- Creazione lead **da contatto esistente** (drawer/form).
- Permessi: rep ⇒ propri; CEO/Backoffice ⇒ global.
- Timeline (CALL/MESSAGE/VISIT/EMAIL), note, reminder.
- Board: `pages/DealsBoardPage.tsx`, `components/leads/*`, `hooks/usePipelineBoard.ts`.

### Fase E — Quick-Order mini-pipeline
- Status: `DRAFT | REVIEW | CONFIRM | ORDERED`
- Lista + dettaglio (drawer) con history.

### Fase F — Reports CEO/Supervisor
- Pagina `pages/ReportsPage.tsx`: 3 widget (trend fatturato, top clienti/prodotti, mix categorie) con range e territorio.
- Con `VITE_USE_MOCK=true` i dati arrivano dal mock.

### Fase G — BE Stubs
- In `services/crm-core-service` aggiungi router stub abilitato da `STUB_MODE=true`.
- Pydantic models + endpoint: `/contacts`, `/crm/leads`, `/crm/orders`, `/analytics/*`, `/crm/accounts/snapshots`.
- Fixture JSON in `app/stubs/*.json`.

## Acceptance
- FE build ok con mock on/off; BE stub risponde come da fixture.
- Nessun errore console; lint/TS ok.
- PR con guida run mock/stub e note npm security.
