# 📘 Nexus CRM - Rules Reference

Questa cartella raccoglie le regole fondamentali per pipeline, API e logiche di transizione.

## Contenuto
- **business_rules_pipeline_v4.md** → logica di business completa (fasi, eccezioni, archiviazione)
- **api_map.yml** → mappa degli endpoint e delle relazioni FE/BE
- **pipeline_rules_map.ts** → mappa di adiacenze e ricicli, importabile nel frontend

## Uso
Prima di modificare pipeline o hook in frontend/backend:
1. Consultare questi file per garantire coerenza.
2. Codex deve sempre leggere questa cartella prima di ogni modifica.

