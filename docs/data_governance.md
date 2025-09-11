# NEXUS-CRM - Data Governance & Metadata Standards
**Versione:** 1.0 | **Owner:** Data Engineering | **Review:** Quarterly

## 1. ARCHITETTURA DATI

### 1.1 Data Flow Architecture
[Sources] → [Ingest] → [Transform] → [Master Data] → [BI/Analytics]
↓           ↓           ↓            ↓              ↓
CSV Files → ETL Pipeline → Normalized → Star Schema → Dashboards

### 1.2 Storage Layers
| Layer | Location | Purpose | Retention |
|-------|----------|---------|-----------|
| Raw | /data_sources/ | Sorgenti originali | Permanente |
| Processed | /data_exports/ | Dataset BI-ready | 2 anni |
| Archive | /backups/ | Storico versioni | 7 anni |

## 2. STANDARD FORMATI DATI

### 2.1 Date Standards (ISO 8601)
- **Formato:** YYYY-MM-DD
- **Timezone:** UTC default
- **Null handling:** '1900-01-01' per date sconosciute

### 2.2 Identifier Standards
- **Customer UUID:** uuid5(NEXUS_NAMESPACE, f"customer|{cap_norm}|{cliente_canonico}")
- **Product UUID:** uuid5(NEXUS_NAMESPACE, f"product|{codice_norm}")
- **Transaction ID:** Sequenziale per sessione ETL

### 2.3 Text Standards
- **Encoding:** UTF-8
- **Case:** Upper case per codici, Title case per nomi
- **Trim:** Automatico su tutti i campi testo

### 2.4 Numeric Standards
- **Monetari:** Decimal(18,2) - sempre 2 decimali
- **Quantità:** Integer o Float secondo business logic
- **Percentuali:** 0.0-1.0 range (non 0-100)

## 3. SCHEMA DATI

### 3.1 Fact Tables
- **DF_VENDITE_RECENTI:** Transazioni periodo corrente
- **DF_VENDITE_STORICHE_RICOSTRUITE:** Dati storici con imponibile calcolato
- **DF_VENDITE_COMPLESSIVO:** Vista unificata 2022-oggi

### 3.2 Dimension Tables
- **MASTER_ANAGRAFICA_CLIENTI:** Customer master con MDM
- **MASTER_ANAGRAFICA_PRODOTTI:** Product catalog con fallback

### 3.3 Key Relationships
FACT_SALES → DIM_CUSTOMER (customer_uuid)
FACT_SALES → DIM_PRODUCT (product_uuid)
FACT_SALES → DIM_DATE (data)

## 4. DATA QUALITY RULES

### 4.1 Mandatory Checks
- ✅ No unnamed_* columns
- ✅ No NULL in primary keys (UUIDs)
- ✅ Date format ISO compliance
- ✅ Monetary precision 2 decimals

### 4.2 Business Rules
- Quantità > 0 per vendite attive
- Imponibile >= 0 sempre
- Customer_uuid unique per anagrafica
- Product_uuid unique per catalogo

### 4.3 Validation Pipeline
1. **Ingest:** Format validation
2. **Transform:** Business rules check  
3. **Export:** Final quality gate

## 5. CLASSIFICAZIONE DATI

### 5.1 Sensitivity Levels
- **PUBLIC:** Aggregati, metriche anonime
- **INTERNAL:** Customer analytics, product performance
- **CONFIDENTIAL:** PII, financial details, pricing
- **RESTRICTED:** Strategic data, forecasts

### 5.2 Access Control
| Role | Public | Internal | Confidential | Restricted |
|------|--------|----------|--------------|------------|
| BI Analyst | ✅ | ✅ | ❌ | ❌ |
| Data Engineer | ✅ | ✅ | ✅ | ❌ |
| Management | ✅ | ✅ | ✅ | ✅ |

## 6. PIPELINE STANDARDS

### 6.1 ETL Phases
1. **Fase 1:** Ingest & Normalization
2. **Fase 2:** MDM Clienti
3. **Fase 3:** MDM Prodotti  
4. **Fase 4:** Enrichment
5. **Fase 5:** Historical Reconstruction
6. **Fase 6:** Dataset Creation
7. **Fase 7:** Export

### 6.2 Error Handling
- **Graceful degradation:** Pipeline continua con warnings
- **Fallback strategies:** Product catalog auto-generation
- **Logging:** Structured logs per debugging

### 6.3 Performance SLAs
- **Full pipeline:** < 10 minuti
- **Incremental updates:** < 2 minuti
- **Data freshness:** Daily refresh minimum

## 7. CHANGELOG & VERSIONS

| Date | Version | Changes | Impact |
|------|---------|---------|--------|
| 2025-09-11 | 1.0 | Initial data governance framework | Baseline |
| 2025-09-11 | 1.1 | ISO 8601 date standardization | Critical fix |

---
**Compliance:** GDPR-ready, SOX compatible  
**Next Review:** 2025-12-11  
**Contact:** data-engineering@tsvapo.c
