# 📜 Master Context Protocol - NEXUS-CRM
*Ultimo Aggiornamento: 26 agosto 2025*

## 🧠 Obiettivo del Documento
Fornire un protocollo di contesto persistente per lo sviluppo del progetto **NEXUS-CRM**, garantendo l'allineamento tra gli obiettivi di business di **TSvapo** e l'implementazione tecnica.

## 📦 Progetto
* **Nome:** NEXUS-CRM
* **Visione:** Creare un "Hub di Intelligenza del Cliente" per centralizzare e analizzare tutte le interazioni, supportando i flussi di vendita proattivi (Push) e reattivi (Pull).

## 🧱 Stack Tecnologico
* **Frontend:** SvelteKit *(Pianificato)*
* **Backend/API:** Python + FastAPI
* **Database:** PostgreSQL + Prisma ORM
* **Infrastruttura:** Docker su Hetzner Cloud
* **CI/CD:** GitHub Actions *(Pianificato)*

## 📂 Struttura Modulare e Stato Attuale

| Modulo | Stato | Descrizione |
| :--- | :--- | :--- |
| **Auth & Core (Fasi 0-1)** | ✅ **Completato** | Back-end stabile con gestione sicura di Utenti, Contatti, Prodotti, Lead, Ordini e logica di Soft-Delete. |
| **Analytics & Dashboard (Fase 2)** | 🟡 **In Corso** | Definizione KPI, sviluppo script di importazione dati storici e creazione delle API per la dashboard. |
| **Integrazione Percorsi (Fase 3)** | ⬜ **Pianificato** | Integrazione del microservizio esistente per l'ottimizzazione dei giri di visite. |
| **Marketing & Loyalty (Fase 4+)** | 🕓 **Pianificato** | Estensioni future per la gestione di campagne e programmi di fidelizzazione. |

## 📊 KPI Tecnici Monitorati
* Tempo medio risposta API < 200ms
* Caricamento UI < 1s *(obiettivo per il front-end)*
* Uptime 99.9%
* Costi operativi < €100/anno

## 🔐 Sicurezza
* Autenticazione JWT
* **Controllo degli Accessi Basato sui Ruoli (RBAC):** `Commerciale`, `Supervisore`, `Admin`.
* **Soft-Delete:** I dati critici non vengono mai cancellati fisicamente, ma archiviati per garantire integrità e recuperabilità.
* Audit log implicito tramite il modello `Interaction`.

## 🔁 Sinergia Prevista (BA&DS ↔️ AI)
> “Tu porti la logica di business e i dati, io l'architettura e il codice. Insieme, trasformiamo i dati in valore.”