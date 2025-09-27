# Nexus CRM — Fixture & Stub Specs (authoritative)

## Convenzioni
- ID prefissi: `ct_` (contact), `ld_` (lead), `ord_` (order), `ev_` (event).
- Timestamp ISO-8601 Z, valute EUR.
- `Territory`: `'FRANCESCO' | 'JOHN' | 'IVAN_CEO'`.

## Utenti demo (aggiornati)
- **Alex Mechis** — `user-alex` — `BACKOFFICE` — territories: `['FRANCESCO','JOHN','IVAN_CEO']`
- **Ivan Cernetti** — `user-ivan` — `CEO` — territories: `['FRANCESCO','JOHN','IVAN_CEO']`
- **Francesco Rinaldi** — `user-francesco` — `SALES_MANAGER` — `['FRANCESCO']`
- **John Bianchi** — `user-john` — `SALES_REP` — `['JOHN']`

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

Stage: QUALIFY | DISCOVERY | NEGOTIATION | CONFIRM | WON | LOST

```
{
  "id":"ld_01J…","contactId":"ct_01J…","ownerId":"user-francesco","territory":"FRANCESCO",
  "title":"Refill linea RTM","stage":"NEGOTIATION",
  "value":{"amount":800.0,"currency":"EUR"},"probability":0.6,
  "notes":"Richiesta sconto 5%","createdAt":"2025-09-20T09:12:00Z","updatedAt":"2025-09-25T15:20:00Z",
  "timeline":[{"id":"ev_01J…","at":"2025-09-22T10:00:00Z","channel":"CALL","summary":"Prima chiamata","meta":{"durationMin":8}}],
  "reminder":{"nextAt":"2025-09-29T08:00:00Z","snoozedUntil":null}
}
```

Endpoint stub: GET /crm/leads (filtri ownerId,territory,stage,q,sort,paging), POST /crm/leads (da contactId), GET /crm/leads/{id}, PATCH /crm/leads/{id}/stage, PATCH /crm/leads/{id}.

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
{"stageCounts":{"QUALIFY":12,"DISCOVERY":9,"NEGOTIATION":7,"CONFIRM":3,"WON":22,"LOST":11}}
```

	•	/analytics/pipeline-metrics

```
{
 "conversionRates":{"QUALIFY→DISCOVERY":0.62,"DISCOVERY→NEGOTIATION":0.55,"NEGOTIATION→CONFIRM":0.48,"CONFIRM→WON":0.7},
 "avgTimeInStageDays":{"QUALIFY":3.2,"DISCOVERY":4.1,"NEGOTIATION":6.5,"CONFIRM":2.0}
}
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

Contatti ≥120 (equidistribuiti), Leads ≥40 (tutti gli stage incl. CONFIRM), Ordini ≥60, Analytics coerenti (derivati dove possibile).

## Validazione

Pydantic su BE; tipi TS aggiornati in src/types/.