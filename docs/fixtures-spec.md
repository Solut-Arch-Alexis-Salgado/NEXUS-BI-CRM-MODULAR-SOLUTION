# Nexus CRM — Fixture & Stub Specs (authoritative)

## Convenzioni
- ID prefissi: `ct_` (contact), `ld_` (lead), `ord_` (order), `ev_` (event).
- Timestamp ISO-8601 Z, valute EUR.
- `Territory`: `'FRANCESCO' | 'JOHN' | 'IVAN_CEO'`.

## Utenti demo (aggiornati)
- **Alexis Salgado** — `user-alex` — `BACKOFFICE` — territori: `['FRANCESCO','JOHN','IVAN_CEO']`
- **Ivan Cernetti** — `user-ivan` — `CEO` — territori: `['FRANCESCO','JOHN','IVAN_CEO']`
- **Francesco Butera** — `user-francesco` — `SALES_MANAGER` — territori: `['FRANCESCO']`
- **John Sforza** — `user-john` — `SALES_REP` — territori: `['JOHN']`

> Permessi: `role in {'BACKOFFICE','CEO'}` ⇒ accesso globale; altri ⇒ solo territori assegnati.

## Contatti (shape)
```jsonc
{
  "id":"ct_01J…","ownerId":"user-john","territory":"JOHN",
  "firstName":"Mario","lastName":"Rossi","email":"mario.rossi@example.it",
  "phone":"+39 02 123456","company":"Example S.p.A.",
  "region":"Lombardia","province":"MI",
  "tags":["PROSPECT"],
  "rfm":{"recencyDays":45,"frequency":3,"monetary":4200.0,"segment":"B"},
  "clusters":{"clienti":"C2","prodotti":"P3"}
}
```

Filtri validi: q, region, province, tags[], segment, cluster_clienti, cluster_prodotti, ownerId, territory, page, pageSize, sort=field:asc|desc.
Risposta lista: {"items":[...],"page":1,"pageSize":25,"total":123}.

## Leads (stage & shape)

Stage PUSH: NUOVI | QUALIFICATI | PROPOSTA | NEGOZIAZIONE | CONFERMA | ATTIVO | PERSO

Stage PULL: NUOVO_ORDINE | IN_LAVORAZIONE | EVASO | NON_EVASO

```
{
  "id":"ld_01J…","contactId":"ct_01J…","ownerId":"user-francesco","territory":"FRANCESCO",
  "title":"Refill linea RTM","stage":"NEGOZIAZIONE",
  "value":{"amount":800.0,"currency":"EUR"},"probability":0.6,
  "notes":"Richiesta sconto 5%","createdAt":"2025-09-20T09:12:00Z","updatedAt":"2025-09-25T15:20:00Z",
  "timeline":[{"id":"ev_01J…","at":"2025-09-22T10:00:00Z","channel":"CALL","summary":"Prima chiamata","meta":{"durationMin":8}}],
  "reminder":{"nextAt":"2025-09-29T08:00:00Z","snoozedUntil":null}
}
```

Endpoint stub: GET /crm/leads (filtri ownerId,territory,stage,q,sort,paging), POST /crm/leads (da contactId), GET /crm/leads/{id}, PATCH /crm/leads/{id}/stage, PATCH /crm/leads/{id}.

## Pipeline PULL

Fixture: `crm_pipeline_pull.json` — shape

```
{
  "id":"pl_01J…","contactId":"ct_001","ownerId":"user-john",
  "status":"IN_LAVORAZIONE","expectedValue":8200.5,"lastOrderDate":"2025-09-23",
  "notes":"Rifornimento trimestrale in preparazione.","createdAt":"2025-09-01T09:00:00Z","updatedAt":"2025-09-24T08:00:00Z"
}
```

Endpoints stub: GET `/crm/pipeline/pull`, PATCH `/crm/pipeline/pull/{id}`, POST `/crm/pipeline` (payload `{ pipeline: 'PULL', ... }`).

## Quick-Order (status & shape)

Status: DRAFT | REVIEW | CONFIRM | ORDERED

```
{
 "id":"ord_01J…","contactId":"ct_01J…","ownerId":"user-francesco","territory":"FRANCESCO",
 "status":"REVIEW",
 "items":[{"sku":"VG120-250-RTM","name":"VG 120 (250) RTM","qty":4,"unitPrice":6.5}],
 "totals":{"subtotal":26.0,"vatPct":22,"vat":5.72,"grandTotal":31.72},
 "history":[{"at":"2025-09-18T09:00:00Z","status":"DRAFT"},{"at":"2025-09-18T10:30:00Z","status":"REVIEW"}],
 "createdAt":"2025-09-18T09:00:00Z","updatedAt":"2025-09-18T10:30:00Z"
}
```

## Analytics (risposte)
	•	/analytics/kpis?scope=contabile|analitico_full[&territory&from&to&segment=top_clienti_90d]

```
[
  {"code":"revenue_90d","label":"Fatturato 90d","value":12345.67,"unit":"EUR","deltaPct":-0.08},
  {"code":"orders_30d","label":"Ordini 30d","value":124,"unit":"COUNT","deltaPct":0.12}
]
```

	•	/analytics/pipeline-summary

```
{
  "totalLeads": 40,
  "weightedPipeline": 48600,
  "forecastNext90Days": 61200,
  "stageCounts": {
    "NUOVI": 8,
    "QUALIFICATI": 7,
    "PROPOSTA": 6,
    "NEGOZIAZIONE": 5,
    "CONFERMA": 4,
    "ATTIVO": 6,
    "PERSO": 4
  }
}
```

	•	/analytics/pipeline-metrics

```
[
  {"stage":"NUOVI","leadCount":8,"totalValue":12400,"conversionRate":0.62},
  {"stage":"QUALIFICATI","leadCount":7,"totalValue":17800,"conversionRate":0.55},
  {"stage":"PROPOSTA","leadCount":6,"totalValue":16200,"conversionRate":0.5},
  {"stage":"NEGOZIAZIONE","leadCount":5,"totalValue":9800,"conversionRate":0.48},
  {"stage":"CONFERMA","leadCount":4,"totalValue":19600,"conversionRate":0.7},
  {"stage":"ATTIVO","leadCount":6,"totalValue":40210.5,"conversionRate":1},
  {"stage":"PERSO","leadCount":4,"totalValue":5200,"conversionRate":0}
]
```

	•	/analytics/territory-performance

```
[
 {"territory":"FRANCESCO","revenue":45210.0,"orders":81},
 {"territory":"JOHN","revenue":38900.5,"orders":69},
 {"territory":"IVAN_CEO","revenue":91200.3,"orders":120}
]
```

## Account snapshots

`/crm/accounts/snapshots`

```
[{
 "accountId":"acc_01J…","contactId":"ct_01J…","company":"Example S.p.A.","territory":"FRANCESCO",
 "lastOrderAt":"2025-09-21T12:00:00Z","revenue90d":7230.0,"orders90d":12,
 "rfm":{"recencyDays":5,"frequency":6,"monetary":7230.0,"segment":"A"}
}]
```

## Dataset minimi demo

Contatti ≥120 (equidistribuiti), Leads ≥40 (tutti gli stage incl. CONFERMA), Ordini ≥60, Analytics coerenti (derivati dove possibile).

## Validazione

Pydantic su BE; tipi TS aggiornati in src/types/.