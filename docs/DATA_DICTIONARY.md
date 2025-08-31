# 📚 Data Dictionary

**Versione:** 1.0
**Ultimo Aggiornamento:** 29 agosto 2025

Questo documento definisce la struttura dei data model prodotti dalla pipeline ETL.

---

### Dataframe 1: `DF_VENDITE_NETTE_CONSOLIDATO`

**Scopo:** Fornire una visione completa di ogni singola riga di vendita di prodotti, arricchita con tutto il contesto disponibile sul cliente e sul prodotto. Questo è il dataframe per le analisi operative e strategiche.

| Nome Colonna (Metadata) | Tipo di Dato | Descrizione | Fonte Originale |
| :--- | :--- | :--- | :--- |
| `ID_Ordine` | `string` | ID univoco della fattura/ordine. | `Numero` da export |
| `Data_Ordine` | `datetime` | Data completa dell'ordine. | `DataDocumento` da export |
| `Anno` | `integer` | Anno dell'ordine (estratto). | `DataDocumento` |
| `Mese` | `integer` | Mese dell'ordine (estratto). | `DataDocumento` |
| `Settimana_Del_Mese`| `integer` | Settimana del mese (calcolata). | `DataDocumento` |
| `ID_Contatto_Unificato`| `string` | ID del Master Customer Record. | `ID_Contatto` da `DB_Clienti`|
| `Nome_Cliente`| `string` | Nome del cliente unificato. | `Cliente` da `DB_Clienti` |
| `CAP` | `string` | CAP della sede del cliente. | `CAP` da `DB_Clienti` |
| `Regione` | `string` | Regione del cliente. | `Regione` da `DB_Clienti` |
| `Cluster_Mercato` | `string` | Segmento di mercato del cliente. | `Cluster_M` da `DB_Clienti` |
| `Segmento_RFM` | `string` | Segmento RFM del cliente. | `RFM_Segmentation` da Brevo |
| `CLV_Classe` | `string` | Classe di Customer Lifetime Value. | `CLV_Classe` da Brevo |
| `SKU_Prodotto` | `string` | Codice univoco del prodotto. | `Codice` da export |
| `Nome_Prodotto` | `string` | Nome pulito del prodotto. | `Nome` da export |
| `MacroCategoria_Prodotto`| `string` | Gerarchia di prodotto (Liv. 1). | `Categoria` da `Consolidato` |
| `Quantita` | `integer` | Quantità venduta del prodotto. | `Quantita` da export |
| `Imponibile_Riga` | `float` | Valore imponibile della riga. | `Imponibile` da export |

---

### Dataframe 2: `DF_COSTI_E_IMPOSTE_ARCHIVIATO`

**Scopo:** Mantenere uno storico completo di tutte le voci di costo e imposta per la riconciliazione contabile e l'analisi finanziaria.

| Nome Colonna (Metadata) | Tipo di Dato | Descrizione | Fonte Originale |
| :--- | :--- | :--- | :--- |
| `ID_Ordine` | `string` | ID univoco della fattura/ordine a cui si riferisce. | `Numero` da export |
| `Data_Documento` | `datetime` | Data del documento. | `DataDocumento` |
| `ID_Contatto_Raw` | `string` | ID del cliente come appare nel file grezzo. | `Cliente` da export |
| `Tipo_Voce` | `string` | Descrizione della voce (es. Spese Spedizione, ADM). | `Nome` da export |
| `Imponibile_Voce` | `float` | Valore imponibile della voce di costo/imposta. | `Imponibile` |
| `IVA_Voce` | `float` | Valore dell'IVA sulla voce. | `IVA` |