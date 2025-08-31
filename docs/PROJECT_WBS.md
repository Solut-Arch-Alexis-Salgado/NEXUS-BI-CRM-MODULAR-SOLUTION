# Work Breakdown Structure (WBS) & Roadmap - NEXUS-CRM
*Ultimo aggiornamento: 26 agosto 2025*

Questo documento scompone le fasi di sviluppo e traccia lo stato di avanzamento.

---
### FASE 0 & 1: FONADMENTA E CRM CORE
**Stato:** ✅ **COMPLETATA**

**Obiettivo Raggiunto:** È stato costruito un back-end robusto e scalabile. Il sistema gestisce l'autenticazione sicura, l'intero ciclo di vita di contatti e trattative, e implementa una logica di archiviazione sicura dei dati (soft-delete). Le fondamenta sono pronte per le fasi successive.

#### Dettaglio Task Completati - Fase 0
| Task ID | Task | Stato |
| :--- | :--- | :--- |
| **0.1** | Setup Ambiente e DB | ✅ **Fatto** |
| **0.2** | Creare Endpoint di Registrazione | ✅ **Fatto** |
| **0.3** | Implementare Hashing Password | ✅ **Fatto** |
| **0.4** | Creare Endpoint di Login | ✅ **Fatto** |

#### Dettaglio Task Completati - Fase 1
| Task ID | Task | Stato |
| :--- | :--- | :--- |
| **1.1** | Implementare Protezione Endpoint | ✅ **Fatto** |
| **1.2** | Sviluppo e Sicurezza CRUD Contatti | ✅ **Fatto** |
| **1.3** | Refactoring e Migrazione Schema Dati | ✅ **Fatto** |
| **1.4** | Implementazione Logica Soft-Delete | ✅ **Fatto** |

---
### FASE 2: ANALYTICS & DASHBOARD (In Corso)
**Obiettivo:** Creare una dashboard per visualizzare i KPI e importare i dati storici.

| Task ID | Task | Deliverable | Stato |
| :--- | :--- | :--- | :--- |
| **2.1** | Progettazione KPI con Stakeholder | Documento che definisce 3-5 KPI chiave. | ⬜ **Prossimo Task** |
| **2.2** | Sviluppo Script di Importazione Storica (ETL) | Script Python per popolare il DB. | ⬜ Da fare |
| **2.3** | Sviluppo API di Sincronizzazione | Endpoint per accettare dati in tempo reale. | ⬜ Da fare |
| **2.4** | Creazione Motore Analitico nel Back-end | Logica interna per pre-calcolare i KPI. | ⬜ Da fare |
| **2.5** | Sviluppo API per la Dashboard | Un endpoint `GET /dashboard/summary`. | ⬜ Da fare |
| **2.6** | Sviluppo Componente UI Dashboard (SvelteKit) | La prima interfaccia grafica del progetto. | ⬜ Da fare |

---
### FASE 3: INTEGRAZIONE MODULO PERCORSI (Pianificato)
...