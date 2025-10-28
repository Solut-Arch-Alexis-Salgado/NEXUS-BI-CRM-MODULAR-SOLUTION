# Business Rules — Pipeline (PUSH & PULL)

## 0) Invarianti
- Un **contatto** può appartenere a **una sola pipeline** e **una sola fase** alla volta.
- Transizioni controllate da `PIPELINE_RULES` (vedi `pipeline_rules_map.ts`) + permessi BE.
- Archivio disponibile in tutte le fasi (con motivazione), con regole speciali:
  - **Archivia – Successfully** solo in `PULL/EVASO` e `PUSH/ATTIVO` (assegna label “Cliente Attivo”).
  - **Archivia – Perso** richiede **nota obbligatoria**.
- **Riciclo**: da `PUSH/PERSO` → `PUSH/QUALIFICATI` (unica eccezione “indietro”).

## 1) Pipeline PUSH (lead mgmt)
Fasi: `NUOVI → QUALIFICATI → PROPOSTA → NEGOZIAZIONE → { ATTIVO | PERSO }`
- `NUOVI` → `QUALIFICATI`
- `QUALIFICATI` → `PROPOSTA`
- `PROPOSTA` → `QUALIFICATI` | `NEGOZIAZIONE`
- `NEGOZIAZIONE` → `PROPOSTA` | `ATTIVO` | `PERSO`
- `ATTIVO` → (niente) | Archivia Successfully
- `PERSO` → `QUALIFICATI` (riciclo obbliga nota)

## 2) Pipeline PULL (order mgmt)
Fasi: `NUOVO_ORDINE → IN_LAVORAZIONE → { EVASO | NON_EVASO }`
- `NUOVO_ORDINE` → `IN_LAVORAZIONE`
- `IN_LAVORAZIONE` → `EVASO` | `NON_EVASO`
- `EVASO` → (niente) | Archivia Successfully
- `NON_EVASO` → `IN_LAVORAZIONE` (riapertura)

## 3) Promozione PUSH → PULL
- Azione “Promuovi a PULL” disponibile da fasi positive PUSH.
- BE valida e crea membership PULL coerente.

## 4) UI/UX
- Azioni “Sposta a…” propongono solo destinazioni **ammesse** dalla regola di adiacenza.
- Motivazione **obbligatoria** per “Perso”.
- Ottimismo + invalidazioni: source & target column, summaries, contacts.
- Le card pipeline mostrano tre azioni rapide: **Sposta avanti**, **Sposta indietro** (solo eccezioni) e **Archivia**.
- Motivazioni archiviazione disponibili sempre grazie al fallback statico: `NESSUNA_RISPOSTA`, `BUDGET_INSUFFICIENTE`, `NON_INTERESSATO`, `TEST`, `ALTRO`, `SUCCESSO_CLIENTE_ATTIVO`.

## 5) Tracciamento
- Timeline transizioni: timestamp, from/to, pipeline, user, motivo (se archiviazione).

<!-- ANCHOR: RULES_DOCS_CANONICAL_BEGIN -->
## Canonical & Aliases

- **Fonte canonica** delle regole: `GET /pipeline/rules` (backend).  
- La UI applica **alias bidirezionali** per compatibilità:
  - **PUSH:** `NUOVI ↔ NUOVI_LEAD`, `ATTIVO ↔ WON`, `PERSO ↔ LOST`
  - **PULL:** `NUOVO_ORDINE ↔ IN_ATTESA`, `EVASO ↔ CHIUSO`, `NON_EVASO ↔ IN_LAVORAZIONE`
- Il FE tenta sempre il **caricamento runtime** delle regole; se non riuscito, **fallback** allo statico `PIPELINE_RULES`.
- Le motivazioni (es. `NUOVI_LEAD`) sono lette da `/pipeline/rules`; se assenti, fallback a:
  - `NUOVI_LEAD`: `["Lead qualificato", "Dati di contatto confermati"]`.

> **Nota:** ogni modifica locale a `PIPELINE_RULES` deve essere rispecchiata lato backend, ma la fonte verità resta l’endpoint canonico.
/* timestamp auto: aggiornato runtime */
<!-- ANCHOR: RULES_DOCS_CANONICAL_END -->
