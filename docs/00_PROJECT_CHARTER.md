# 📜 Project Charter: NEXUS-CRM

**Versione:** 1.2
**Ultimo Aggiornamento:** 29 agosto 2025

## 1. Visione Strategica

NEXUS-CRM è progettato per diventare il **sistema nervoso centrale** di tutte le interazioni con i clienti di TSvapo. L'obiettivo è fornire una visione a 360 gradi, trasformando i dati grezzi in strategie di vendita vincenti e predittive attraverso una pipeline di dati scientificamente validata.

## 2. Obiettivi di Progetto (OKR)

* **Obiettivo 1: Creare una Fonte di Verità Unificata (Single Source of Truth).**
    * **Key Result 1.1:** Implementare una pipeline ETL multi-sorgente per consolidare i dati di vendita grezzi, le anagrafiche esterne e le analisi pre-esistenti in un **Master Customer Record**.
    * **Key Result 1.2:** Unificare tutte le interazioni (email, visite, ordini) in una "Card-Persona" per ogni cliente.
* **Obiettivo 2: Aumentare l'Efficienza Operativa.**
    * **Key Result 2.1:** Ridurre il tempo operativo degli agenti di almeno il 40%.
* **Obiettivo 3: Fornire Insight Statistici Affidabili.**
    * **Key Result 3.1:** Implementare il framework VAP (Validazione Analitica e Preprocessing) per garantire la validità statistica di tutti i dati prima dell'analisi.
    * **Key Result 3.2:** Costruire una dashboard direzionale basata su KPI derivati dal **Golden Record** validato.

Il sistema gestirà in modo integrato due flussi operativi fondamentali:
1.  **Flusso "Push" (Vendita Proattiva):** Supporta gli agenti commerciali nello sviluppo di nuove opportunità, dalla creazione di un lead fino alla chiusura della trattativa.
2.  **Flusso "Pull" (Vendita Reattiva):** Gestisce in modo efficiente gli ordini che arrivano direttamente dai clienti.

## 3. Architettura e Scope di Progetto

### Moduli Funzionali
L'architettura è modulare per garantire scalabilità e manutenibilità:

* **Modulo 0 & 1: Sicurezza e CRM Core (✅ Completato):** Il cuore del sistema è stabile. Gestisce utenti, contatti, trattative, ordini e la logica di sicurezza.
* **Modulo 2: Analytics & Dashboard (🔄 In Corso):** Trasformerà i dati raccolti in grafici e indicatori (KPI) per monitorare le performance.
* **Modulo 3: Ottimizzazione Percorsi (🗓️ Pianificato):** Integrerà lo strumento per pianificare in modo efficiente i giri di visite.
* **Modulo 4: Marketing & Comunicazione (🗓️ Pianificato):** Gestirà l'invio di newsletter e comunicazioni, tracciando ogni interazione.

### Scope Dettagliato
* **In-Scope:** Sviluppo dei moduli sopra citati, creazione di un servizio `datascience-worker` isolato, integrazione con DB E-commerce, deployment su Hetzner via Docker.
* **Out-of-Scope (per MVP):** App mobile nativa, integrazione con sistemi di contabilità esterni.

## 4. Stakeholder Principali

* **Project Sponsor:** CEO, CMO (TSvapo)
* **Utenti Finali:** Team Commerciale, Management
* **Team di Sviluppo:** Business Analyst & Data Scientist (BA&DS), Lead Developer (Codex)