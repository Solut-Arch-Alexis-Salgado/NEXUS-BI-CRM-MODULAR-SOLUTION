# Nexus CRM — Frontend Enhancements (A–E)

## Contesto
L’MVP attuale mostra dashboard, contatti e pipeline ma molte card restano vuote perché le API analytics/CRM estese non sono ancora presenti. Questo documento definisce i requisiti **UI/UX + comportamento** da implementare SUBITO (con mock/stub) e che poi verranno collegati alle API reali.

---

## A) Contatti — Ricerca e Facets (client-side → server-side)

### Obiettivo
Consentire a ciascun utente di filtrare **i propri** contatti rapidamente per:
- Testo libero: `nome`, `email`, `azienda`
- Facets: `Regione`, `Provincia`, `Tag` (Prospect/Cliente), `Segmento RFM`, `Cluster_fraClienti`, `Cluster_fraProdotti`, `Owner` (se necessario)

### UI/UX
- Barra superiore:  
  - `Input.Search` (debounced 300 ms) con placeholder “Cerca per nome, email o azienda…”
  - `Select` multipli per **Regione**, **Provincia**, **Tag**, **Segmento RFM**, **Cluster_fraClienti**, **Cluster_fraProdotti**, **Owner** (se visibile)
  - Badge con conteggio risultati
- Tabella contatti con colonne: Nome, Email, Telefono, Azienda, Regione, Provincia, Tag, Segmento RFM, Owner
- **MVP**: filtri client-side (sull’array in memoria).  
  **Fase 2**: quando disponibili le API, passare a query server-side con query string.

### Stato/Query
- Key React Query: `['contacts', user.id]` (+ params lato Fase 2)
- Persistenza filtri su `localStorage` (chiave: `nexus-contacts-filters/<userId>`)

### Accettazione
- Digitando “mario” compaiono solo contatti con `mario` in nome/email/azienda.
- Selezionando Regione=“Lombardia” e Tag=“Prospect” la lista si aggiorna.
- Reset filtri ripristina i risultati completi.

---

## B) Leads — Creazione, Drawer Dettaglio, Pipeline con tappa “Conferma”

### Obiettivo
- **Sales rep (John, Francesco)**: possono creare *solo* leads **per contatti esistenti di loro proprietà** (niente contatti “nuovi” in questa fase).
- **Ivan (CEO/Senior)**: può creare leads e visualizzare/gestire report.

### Regole
- Creazione lead: selettore “Contatto” (autocomplete sui contatti dell’owner), campi: `titolo`, `valore_opportunità`, `fonte`, `note`, `territorio`.
- Pipeline fasi (kanban):
  1. Qualificazione
  2. **Negoziazione**
  3. **Conferma** *(nuova fase fra Negoziazione e Won/Lost, per misurare lead time di risposta interno/esterno e variazioni d’ordine)*
  4. Won
  5. Lost

### Drawer/Pop-up Lead
- Clic su una card lead → Drawer con:
  - Dati contatto (read-only se non owner)
  - Campi lead editabili (titolo, valore, note, stadio)
  - Timeline “Customer Journey” (canali: `chiamata`, `messaggio`, `visita`, `email`, ecc.) con `+` per aggiungere entry
  - Storico variazioni (diff su valore/stadio/owner, timestamp)

### Accettazione
- Un rep **non** può scegliere contatti di altri owner.
- Si può spostare un lead fra fasi con drag&drop; passando su “Conferma” restano tracciati *tempo in fase* e note.
- La timeline accetta più eventi con timestamp e canale.

---

## C) Report Supervisor (Ivan): Trend, Top, Mix, Stagionalità, Cohort

### Obiettivo
Una pagina “Report” con 3 widget principali + toggle avanzati:
1. **Trend fatturato** (range selezionabile: 30/90/365 gg, granularità: mese/settimana)
2. **Top clienti/prodotti** (limit selezionabile, range/territorio)
3. **Mix categorie** (torta/bar)

**Avanzati:**
- **Stagionalità**: sovrapposizione YOY dello stesso periodo (es. ultimi 12 mesi vs 12 mesi precedenti)
- **Cohort**: raggruppa clienti per mese di primo acquisto; mostra retention (fatturato o ordini) per mese “dal primo acquisto”

### Accettazione
- Cambiando territorio/range i grafici si aggiornano.
- La view “Cohort” mostra heatmap (mesi vs mesi-since-first-purchase).
- La “stagionalità” mostra due linee comparabili.

---

## D) Alerte/Reminders per Leads (to-do del commerciale)

### Obiettivo
Aiutare i venditori a non perdere opportunità:
- Badge/alert su lead “in fase da X giorni” > soglia (config)
- Reminder di follow-up: pulsante “Ricordamelo” (es. 2/5/7 giorni)
- Lista “Da fare oggi” (aggregata da scadenze follow-up e SLA fase “Conferma”)

### Accettazione
- Se un lead resta 5+ giorni in Negoziazione/Conferma → badge “⚠ Ritardo”.
- “Ricordamelo” crea un promemoria che appare nella lista To-do alla data scelta.

---

## E) Ordine rapido (flusso PULL) con fasi

### Obiettivo
Tracciare anche il riacquisto (pull) con una mini-pipeline dedicata (2–3 fasi):
- Proposta → Conferma → Evaso (o Annullato)
- Permette di seguire clienti abituali che riacquistano rapidamente.

### UX
- Tab “Ordine Rapido” (lista ultimi re-order del cliente) + bottone “Nuovo re-order”
- Drawer con: ricerca rapida prodotti (autocomplete), quantità, prezzi netti (se disponibili), note
- Stato ordine aggiornabile; timeline canali come per Leads

### Accettazione
- Creazione re-order veloce (< 5 click).
- Stato e date misurate per KPI “lead time pull”.

---

## Stati fittizi / Mock

- **Feature flag**: `VITE_USE_MOCK=true` abilita adapter mock (fixtures/`/mocks`) per:
  - `/analytics/*`, `/crm/leads`, `/crm/orders` finché non esistono le API reali
- Contratti e shape rispecchiano quelli descritti nel documento backend (vedi `Nexus-Backend-API-Plan.md`).

### [2025-10-07] Stato sincronizzazione pipeline
- [x] Badge owner + `client_type` mostrati nella card contatto/pipeline.
- [x] Archivio con esito mutuamente esclusivo (`success` vs `negative`).
- [x] Blocco avanzamento da **Qualificati** se manca `client_type` nel membership.
- [x] Promote-to-PULL: rimozione da `ATTIVO` e inserimento immediato in pipeline `PULL`.

---

## Sicurezza (supply chain)
- In dev: `npm config set ignore-scripts true`; no `postinstall` non necessari.
- CI: `npm ci` (lockfile in repo), `npm audit --omit=dev`, integrazione `@socketsecurity/cli`.

