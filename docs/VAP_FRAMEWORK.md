# 🔬 VAP Framework Specification (Validazione Analitica e Preprocessing)

**Versione:** 1.0
**Data:** 2025-08-29

## 1. Scopo

Il modulo VAP garantisce la robustezza statistica dei dati contenuti nel `analytics_golden_record` prima che vengano utilizzati per la creazione di dashboard o modelli di machine learning. Il suo output è duplice: un **Report Diagnostico** e un **Dataset Validato** pronto per l'analisi.

## 2. Pipeline Operativa

La pipeline del VAP viene eseguita in sequenza, preferibilmente tramite uno script Python eseguito nel `datascience-worker`.

### **Fase 2.5.1: Analisi Univariata**

Per ogni variabile numerica chiave (es. `total_spent`, `recency`, `days_to_close`):
1.  **Test di Normalità:** Eseguire il test di Shapiro-Wilk per verificare se la distribuzione è Gaussiana.
2.  **Calcolo Indici di Forma:** Calcolare Skewness (asimmetria) e Kurtosis (curtosi).
3.  **Visualizzazione:** Generare:
    * Istogramma con curva di densità (KDE).
    * Boxplot per identificare outliers.
    * Q-Q Plot per confronto visivo con la distribuzione normale.

**Output:** Un summary che, per ogni variabile, indica se è normale o no e suggerisce la trasformazione più adatta.

### **Fase 2.5.2: Analisi Bivariata**

1.  **Matrice di Correlazione:**
    * Se le variabili sono normali, calcolare la matrice di correlazione di **Pearson**.
    * Se le variabili non sono normali, calcolare la matrice di correlazione di **Spearman** (basata sul rango, più robusta).
2.  **Visualizzazione:** Generare una heatmap della matrice di correlazione per identificare rapidamente le relazioni più forti.

**Output:** Identificazione di potenziali problemi di multicollinearità e delle relazioni più significative.

### **Fase 2.5.3: Pipeline di Preprocessing**

Basandosi sugli output delle fasi precedenti, applicare le seguenti trasformazioni:
1.  **Trasformazione Dati:**
    * Per distribuzioni con asimmetria positiva (right-skewed), applicare una trasformazione **Logaritmica** (`np.log1p`).
    * Per casi più complessi, considerare la trasformazione di **Box-Cox**.
2.  **Scaling:**
    * In presenza di outliers significativi (identificati tramite boxplot), usare **`RobustScaler`**, che scala i dati usando la mediana e il range interquartile (IQR), rendendolo meno sensibile ai valori anomali.
    * In assenza di outliers, usare **`StandardScaler`**.

**Output:** Un DataFrame Pandas pre-processato e pronto per il modeling.

### **Fase 2.5.4: Generazione Report Diagnostico**

1.  **Assemblaggio:** Raccogliere tutti i grafici, le tabelle di summary e le conclusioni testuali generate nelle fasi precedenti.
2.  **Esportazione:** Utilizzare una libreria come `Jupyter Notebook` o `WeasyPrint` per generare un report auto-contenuto in formato HTML o PDF.

**Output:** Un documento `VAP_Report_YYYY-MM-DD.html` che riassume lo stato di salute dei dati.