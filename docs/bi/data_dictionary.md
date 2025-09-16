# Data Dictionary — Output BI (5 DF) • Fase 1

## 1) DF_VENDITE_RECENTI_CLEANED (07/2024–oggi)
**Scopo:** reporting operativo PULITO (solo vendite reali, no spese/sconti)
**Filtri applicati:** Rimosse spese spedizione, contrassegno, ADM, sconti, coupon
**Outliers:** Quantità winsorizzate al 99° percentile
- `customer_uuid` *(string, PK fact)* — UUID5 su `cliente_norm|cap_norm`
- `product_uuid` *(string, PK fact)* — UUID5 su `codice_norm`
- `data` *(date ISO)* — YYYY-MM-DD
- `quantita` *(int/float)*
- `imponibile` *(decimal(18,2))* — **originale**
- `periodo_dato` *(string)* — **"Originale"**
- Derivate tempo: `anno`, `mese`, `trimestre`, `semestre`, `settimana_anno`, `settimana_mese`, `giorno_anno`
- Denormalizzate: `cliente`, `nome` (prodotto), `codice`, `cap`, `citta`, `provincia`

## 2) DF_VENDITE_STORICHE_RICOSTRUITE (01/2022–06/2024)
**Scopo:** analisi storiche/coorti (dati **imputati**).  
**Campi chiave (add-on)**
- `imponibile` *(decimal(18,2))* — **ricostruito** = `quantita * prezzo_unitario_medio`
- `_imponibile_calcolato` *(bool)* — **True** (sempre sullo storico)
- `_prezzo_unitario_medio_utilizzato` *(decimal(18,2))* — mediana da RECENTI; fallback MASTER_PRODOTTI; altrimenti `NULL` (imponibile=0)
- `periodo_dato` *(string)* — **"Imputato"**
- Stesse derivate tempo + campi denormalizzati di cui sopra

## 3) DF_VENDITE_COMPLESSIVO
**Scopo:** vista unificata 2022→oggi.  
**Schema:** concat di #1 e #2; `periodo_dato` presente su tutte le righe; campi di tracciabilità `NULL` per periodo **Originale**.

## 4) MASTER_ANAGRAFICA_CLIENTI
**Scopo:** customer master unico.  
**Campi minimi**
- `customer_uuid` *(PK)*, `cliente`, `cap`, `citta`, `provincia`, `regione`, `email`, `telefono`, `tipo_cliente`
- Metriche storiche: `data_primo_ordine`, `data_ultimo_ordine`
- (Se disponibili) da CRM: `rfm_class`, `abc_xyz_class`, `cluster`, `segmento`, `clv`, `email_comunicazione`

## 5) MASTER_ANAGRAFICA_PRODOTTI
**Scopo:** product master unico.  
**Campi minimi**
- `product_uuid` *(PK)*, `codice_norm`, `nome_prodotto`, `categoria`, `classe_prodotto`, `prezzo_unitario` (se definito), `note` (opz.)

---

## Regole Go/No-Go
- Nessuna colonna `unnamed_*`; header in riga 1
- Monetari a **2 decimali**
- `customer_uuid`/`product_uuid` **mai NULL** nella fact; **univoci** nelle dimensioni
- `periodo_dato` ∈ {**Originale**, **Imputato**}
- Copertura storico: se `quantita>0` e `codice_norm` matcha, `imponibile` **valorizzato**
