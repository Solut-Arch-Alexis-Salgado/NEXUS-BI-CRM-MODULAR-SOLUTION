# 📘 PIANO OPERATIVO FINALE — FASE 5+6 COMPRESSA  
## MVP Nexus CRM-BI per T-Svapo  

**Periodo:** 28 ottobre → 10 novembre 2025  
**Responsabile tecnico:** Alexis Salgado (BA&DS / CTO Delivery)  
**Branch:** `codex/align-fastapi-models-with-openapi-spec`  

---

## 🧭 Obiettivi generali  
Rilasciare il **MVP Nexus CRM-BI** stabile e testato entro il 10 novembre 2025, garantendo:  

- Coerenza completa FE/BE per pipeline e archiviazioni.  
- Funzionalità piena sui 3 endpoint critici: `/pipeline-membership`, `/pipeline/transition`, `/contacts/{id}/archive`.  
- Motivazioni di archiviazione operative con fallback garantito.  
- Build QA-ready priva di regressioni e pronta al merge su `main`.  
- Documentazione e changelog finali aggiornati.  

---

## 📆 Macro-struttura temporale  
| Giorno | Data | Fase | Obiettivo giornaliero | Responsabile |
|--------|------|------|------------------------|---------------|
| 1 | 28 ott | Kick-off | Allineamento locale + Docker | Alexis |
| 2 | 29 ott | Dev – Archive Motivations | Mock /archive/reasons + fallback FE | Codex / Alexis |
| 3 | 30 ott | QA intermedio | Test archiviazione + membership | Alexis |
| 4–5 | 31 ott–1 nov | Refactor FE | Semplificazione ActionMenu | Codex |
| 6 | 2 nov | QA funzionale | Test end-to-end | Alexis |
| 7 | 3 nov | Hardening | Pulizia codice | Codex |
| 8 | 4 nov | Documentazione | Aggiornamento docs | Alexis |
| 9 | 5 nov | QA finale | Test regressione + Docker rebuild | Alexis |
| 10–11 | 6–7 nov | Build + Merge | Tag v1.0-MVP + push main | Alexis |
| 12–13 | 8–9 nov | Deploy Demo | Training CEO | Alexis / Ivan |
| 14 | 10 nov | Consegna finale | Release notes e changelog | Alexis |

---

## 🧱 Sottofasi principali  
1️⃣ **Archive Motivations Fallback** – 28–30 ott → Obiettivo: archiviazione stabile con motivi statici e fallback automatico.  
2️⃣ **Refactor FE Pipeline + ActionMenu** – 31 ott–1 nov → Obiettivo: semplificazione interfaccia pipeline (3 pulsanti).  
3️⃣ **QA tecnico e regressione** – 2–5 nov → Obiettivo: coerenza FE/BE e stabilità build.  
4️⃣ **Documentazione e merge finale** – 6–10 nov → Obiettivo: rilascio tag `v1.0-MVP` e handoff CEO.  

---

## 📈 KPI di completamento  
- Stabilità BE: 100% ✅  
- Stabilità FE: ≥95% ✅  
- Motivazioni archiviazione: 100% ✅  
- Build Docker: <3 min ✅  
- QA regressione: 100% ✅  
- Documentazione: 100% ✅  

---

## 🧭 Rischi e mitigazione  
| Rischio | Probabilità | Mitigazione |
|----------|--------------|--------------|
| Ritardo FE | Medio | Parallelizzare QA e sviluppo |
| Conflitti Git | Medio | Creare branch backup pre-merge |
| Mock incoerenti | Basso | Validazione quotidiana |
| Overlap task Codex/QA | Basso | Aggiornamento giornaliero |

---

## 🏁 Obiettivo finale  
📌 **Release MVP Nexus CRM-BI T-Svapo:** 10 novembre 2025 – ore 23:59 CET  
✅ Backend stabile, Frontend funzionante, QA validato, merge su main e documentazione pronta.
