# 🧠 Mappatura Customer Journey ⇄ Moduli CRM Nexus
*Ultimo Aggiornamento: 26 agosto 2025*

Questo documento mappa i touchpoint del Customer Journey (CJ) con le entità del database di NEXUS-CRM e definisce i KPI prioritari per la Fase 2.

---
## 🔁 Fasi del Customer Journey (CJ) e Dati Corrispondenti

| Fase | Descrizione | Touchpoint Principali | Entità CRM Correlata | KPI Suggeriti |
| :--- | :--- | :--- | :--- | :--- |
| **Awareness** | Il potenziale cliente scopre TSvapo | Email marketing, fiera, social media, sito web | `Lead` (con source), `Interaction` (tipo: EMAIL) | Nuovi Lead per Fonte, Tasso di Conversione da Visita a Lead |
| **Consideration** | Il prospect valuta TSvapo | Demo, call, follow-up, invio proposta | `Lead` (status), `Proposal`, `Interaction` (tipo: CALL, VISIT) | Tempo medio da `NEW` a `QUALIFIED`, N. Proposte Inviate |
| **Decision** | Il cliente decide se acquistare | Negoziazione, accettazione proposta | `Lead` (status), `Proposal` (status) | Tasso di Conversione (WON/LOST), Valore Medio Trattativa Vinta |
| **Activation** | Primo ordine e onboarding | Primo acquisto, setup iniziale | `Order` (source: FROM_LEAD o MANUAL) | Tempo medio al Primo Ordine, Valore Primo Ordine (AOV) |
| **Retention** | Il cliente viene fidelizzato | Riordini, supporto post-vendita, visite periodiche | `Order`, `Interaction`, `Visit` | Frequenza di Riordino, Tasso di Abbandono (Churn Rate) |
| **Loyalty** | Il cliente diventa promotore | Testimonianze, referral | `Interaction` (con note specifiche) | Net Promoter Score (NPS), N. di Referral |

---
## 🎯 KPI Prioritari per la Dashboard (Task 2.1)

| Nome KPI | Descrizione | Entità Dati da Usare |
| :--- | :--- | :--- |
| **Valore Totale Ordini (Mese Corrente)** | Somma del `totalValue` di tutti gli `Order` con status `APPROVED` o superiore nel mese. | `Order` |
| **Nuovi Lead Creati (Mese Corrente)** | Conteggio dei `Lead` creati nel mese, suddivisi per `source`. | `Lead` |
| **Tasso di Conversione Pipeline** | Percentuale di `Lead` che passano da `NEW` a `WON` nel periodo. | `Lead` |
| **Distribuzione Clienti per RFM** | Grafico a torta che mostra i segmenti dei clienti importati. | `Contact` (con etichetta RFM) |
| **Prodotti più Venduti (Quantità)** | Classifica dei `Product` più presenti nelle `OrderLine` degli ordini chiusi. | `Product`, `OrderLine` |