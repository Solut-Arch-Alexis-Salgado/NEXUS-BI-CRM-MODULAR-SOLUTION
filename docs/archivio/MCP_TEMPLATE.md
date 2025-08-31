# 📜 Master Context Protocol (MCP) - Modello di Progetto
*Versione 1.0*

## 🧠 Obiettivo del Documento
Questo documento serve come "fonte unica di verità" (Single Source of Truth) per il progetto. Il suo scopo è definire il contesto, gli obiettivi, le regole tecniche e le modalità operative per garantire che tutti i membri del team (umani e AI) lavorino in modo coerente ed efficiente.

---

## 📦 Sezione 1: Definizione del Progetto

### 1.1. Nome del Progetto
* **Nome:** `[Nome in Codice o Ufficiale del Progetto]`
* **Cliente/Stakeholder:** `[Nome Azienda o Dipartimento]`

### 1.2. Visione ed Obiettivi di Business
*Scrivi in 2-3 frasi qual è lo scopo finale del progetto. Quale problema di business risolve? Quale valore crea?*
* **Visione:** `[Es: Creare una piattaforma per ottimizzare la logistica interna.]`
* **Obiettivi Misurabili (SMART):**
    * `[Es: Ridurre i tempi di consegna del 15% entro 6 mesi.]`
    * `[Es: Aumentare l'accuratezza dell'inventario al 99.5%.]`
    * `[Es: Ridurre i costi operativi di €XX.XXX all'anno.]`

### 1.3. Profilo Utenti Finali
*Descrivi chi userà il software. Questo guida la progettazione dell'interfaccia (UX) e delle funzionalità.*
* **Utente Primario:** `[Es: Operatore di Magazzino]`
    * **Necessità:** `[Es: Interfaccia semplice, veloce, utilizzabile da un tablet, con pochi click.]`
* **Utente Secondario:** `[Es: Manager della Logistica]`
    * **Necessità:** `[Es: Dashboard con KPI, reportistica avanzata, capacità di esportare dati.]`

---

## 🧱 Sezione 2: Contesto Tecnico

### 2.1. Stack Tecnologico
*Elenca le tecnologie chiave scelte per il progetto.*
* **Frontend:** `[Es: SvelteKit, React, Vue, ...]`
* **Backend/API:** `[Es: Python + FastAPI, Node.js + Express, ...]`
* **Database:** `[Es: PostgreSQL + Prisma, MySQL, MongoDB, ...]`
* **Infrastruttura & Hosting:** `[Es: Docker su Hetzner, Vercel, AWS, ...]`
* **Servizi Chiave di Terze Parti:** `[Es: Stripe per i pagamenti, Twilio per gli SMS, ...]`

### 2.2. Struttura Modulare
*Descrivi i componenti principali del software. Questo aiuta a ragionare in modo organizzato.*

| Modulo | Stato | Descrizione Breve |
| :--- | :--- | :--- |
| **`[Es: Autenticazione]`** | `[✅ Completato / 🟡 In Corso / ⬜ Pianificato]` | `[Es: Gestisce login, registrazione e ruoli utente.]` |
| **`[Es: Gestione Inventario]`** | `[✅ Completato / 🟡 In Corso / ⬜ Pianificato]` | `[Es: CRUD per i prodotti, gestione scorte.]` |
| **`[Es: Dashboard Analitica]`** | `[✅ Completato / 🟡 In Corso / ⬜ Pianificato]` | `[Es: Visualizzazione dei KPI principali.]` |

### 2.3. KPI Tecnici e Non Funzionali
*Definisci gli standard di qualità del software.*
* **Performance API:** `[Es: Tutte le risposte < 250ms]`
* **Performance UI:** `[Es: Caricamento iniziale pagina < 1.5s]`
* **Uptime:** `[Es: 99.9%]`
* **Costi Operativi:** `[Es: Mantenere i costi sotto i €XXX/mese]`

### 2.4. Principi di Sicurezza
*Definisci le regole di sicurezza fondamentali.*
* **Autenticazione:** `[Es: Token JWT con scadenza a 8 ore.]`
* **Autorizzazione:** `[Es: Controllo degli Accessi Basato sui Ruoli (RBAC) con ruoli Admin, Manager, User.]`
* **Gestione Dati:** `[Es: Implementazione di Soft-Delete su tutte le entità critiche. I dati non vengono mai cancellati fisicamente.]`
* **Backup:** `[Es: Backup giornalieri automatici del database, conservati per 30 giorni.]`

---

## 🤝 Sezione 3: Contesto Operativo e di Collaborazione

### 3.1. Profilo del Referente Tecnico
*Questo sei tu. Definisce il tuo ruolo e le tue aspettative.*
* **Ruolo:** `[Es: Business Analyst & Data Scientist, Full-Stack Developer, ...]`
* **Competenze Chiave:** `[Es: Python, Analisi Dati, Architetture Cloud, ...]`
* **Modalità di Interazione Preferita:** `[Es: Ho bisogno di istruzioni chiare e codice pronto da integrare. Fornisco la logica di business e i requisiti, mi aspetto l'implementazione tecnica.]`

### 3.2. Metodologia di Sviluppo
*Stabilisci le "regole del gioco" per lo sviluppo.*
* **Version Control:** `Git con workflow basato su Feature Branch e Pull Request.`
* **Stile del Codice:** `[Es: Formattazione automatica con Black (Python), Prettier (JS).]`
* **Messaggi di Commit:** `[Es: Seguire la convenzione "Conventional Commits" (es. feat:, fix:, refactor:).]`
* **Documentazione:** `I diagrammi vengono creati "as Code" con Mermaid e salvati in formato .md.`

### 3.3. Sinergia Prevista (Team ↔️ AI)
*Questa è la dichiarazione di intenti della collaborazione.*
> “[Es: Tu porti la visione strategica e i requisiti funzionali, io fornisco l'architettura tecnica, il codice pulito e la documentazione. Insieme, costruiamo un prodotto robusto e scalabile.]”