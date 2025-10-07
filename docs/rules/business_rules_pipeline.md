# Nexus CRM — Business Rules v4 (Pipeline, Transitions, Exceptions)

## 0️⃣ Vincoli generali
- Un contact può appartenere a **una sola pipeline** (`PUSH` o `PULL`).
- Un contact può trovarsi in **una sola fase** per volta.
- Ogni azione di pipeline genera una entry nel **journal**.

## 1️⃣ Pipeline Structure

### PUSH
NUOVI → QUALIFICATI → PROPOSTA ↔ NEGOZIAZIONE → ATTIVO | PERSO  
Eccezioni:  
- `PERSO → QUALIFICATI` (lead_recycle)  
- `ATTIVO → NEGOZIAZIONE` (rework)

### PULL
NUOVO_ORDINE → IN_LAVORAZIONE → EVASO | NON_EVASO  
Eccezioni:  
- `NON_EVASO → IN_LAVORAZIONE` (order_reopen)

## 2️⃣ Archiviazione
- Positiva → `ATTIVO` o `EVASO` → `archive_success`
- Negativa → `PERSO` o `NON_EVASO` → `archive_lost` con motivo + note obbligatorie

## 3️⃣ Journal
| Action | Esempio | Descrizione |
|---------|----------|-------------|
| membership_create | create membership | nuovo contatto in pipeline |
| stage_transition | NUOVI → QUALIFICATI | spostamento normale |
| lead_recycle | PERSO → QUALIFICATI | riattivazione lead |
| rework | ATTIVO → NEGOZIAZIONE | riapertura trattativa |
| order_reopen | NON_EVASO → IN_LAVORAZIONE | riapertura ordine |
| archive_success | ATTIVO/EVASO | chiusura positiva |
| archive_lost | PERSO/NON_EVASO | chiusura negativa |

