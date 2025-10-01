import type { LeadStatus, Territory } from './domain';

export type TimeDimension =
  | 'anno'
  | 'mese'
  | 'trimestre'
  | 'semestre'
  | 'settimana_anno'
  | 'settimana_mese'
  | 'giorno_anno';

export type CustomerDimension = 'customer_uuid';
export type ProductDimension = 'product_uuid' | 'categoria' | 'classe_prodotto';
export type PeriodDimension = 'periodo_dato';

export type MetricKey =
  | 'ricavi'
  | 'ordini'
  | 'quantita_venduta'
  | 'aov'
  | 'ricavi_originali'
  | 'ricavi_imputati';

export type ScopeKey = 'contabile' | 'analitico_full';
export type SegmentKey = 'top_clienti_90d';

export type UnitOfMeasure = 'currency' | 'count' | 'ratio' | 'quantity';

export interface KpiDefinition {
  code: string;
  label: string;
  unit: UnitOfMeasure;
  decimals?: number;
  description?: string;
  scope?: ScopeKey;
}

export interface KpiValue extends KpiDefinition {
  key: string;
  value: number;
  deltaPct?: number;
  trend?: number;
  comparisonLabel?: string;
  segment?: SegmentKey;
}

export interface MetricTimeseriesPoint {
  date: string;
  value: number;
  metric: MetricKey;
  scope: ScopeKey;
  segment?: SegmentKey;
}

export interface PivotQueryFilter {
  field: string;
  operator: 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'in';
  value: string | number | (string | number)[];
}

export interface PivotQuery {
  dimensions: (TimeDimension | CustomerDimension | ProductDimension | PeriodDimension)[];
  measures: MetricKey[];
  filters?: PivotQueryFilter[];
  limit?: number;
  sort?: { field: string; direction: 'asc' | 'desc' }[];
}

export type PivotRow = Record<string, string | number | null>;

export interface PivotResult {
  query: PivotQuery;
  rows: PivotRow[];
}

export interface PipelineMetricSnapshot {
  stage: LeadStatus;
  leadCount: number;
  totalValue: number;
  conversionRate: number;
}

export interface TerritoryPerformance {
  territory: Territory;
  ricavi: number;
  ordini: number;
  quantita_venduta: number;
  topSegmentShare: number;
}

export type TrendViewMode = 'value' | 'deltaPct' | 'both';

export interface TrendPoint {
  date: string;
  revenue: number;
  deltaAbs: number;
  deltaPct: number;
  movingAvg3: number;
}

export interface SeasonalityEntry {
  year: number;
  month: number;
  value: number;
  coef: number;
  stdev: number;
  stability?: number;
}

export interface CategoryPerformanceEntry {
  category: string;
  territory: Territory | 'ALL';
  value: number;
  deltaAbs: number;
  deltaPct: number;
}

export interface CategoryMixRow extends CategoryPerformanceEntry {
  share: number;
}

export interface RfmMixSegment {
  code: string;
  label: string;
  pct: number;
  deltaPct: number;
  totalRevenue?: number;
}

export interface CohortRetentionRow {
  cohort: string;
  periods: number[];
  averageRevenue?: number[];
}
