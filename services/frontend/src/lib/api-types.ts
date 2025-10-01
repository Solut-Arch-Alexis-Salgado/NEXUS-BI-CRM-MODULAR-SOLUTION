import type {
  Contact,
  LeadStatus,
  OrderStatus,
  PipelineType,
  PivotQuery,
  PullPipelineStatus,
  Territory,
  TerritoryFilter,
  JournalEventType,
  JournalPayload,
} from '../types';

export type CohortScope = 'weekly' | 'monthly';

export type QueryParamValue = string | number | boolean | undefined;
export type QueryParamInput = QueryParamValue | QueryParamValue[];

export interface AnalyticsFilterParams {
  territory?: TerritoryFilter;
  scope?: string;
  segment?: string;
  range?: string;
  ownerId?: string;
  [key: string]: QueryParamInput;
}

export type GetAccountSnapshotsParams = AnalyticsFilterParams;

export interface GetKpisParams extends AnalyticsFilterParams {
  metricKeys?: string[];
}

export interface GetPivotParams {
  query: PivotQuery;
  filters?: AnalyticsFilterParams;
}

export interface ContactFilters {
  q?: string;
  region?: string;
  province?: string;
  tags?: string[];
  segment?: string;
  clusterClienti?: string;
  clusterProdotti?: string;
  ownerId?: string;
  territory?: TerritoryFilter;
  page?: number;
  pageSize?: number;
  sort?: string;
}

export interface PaginatedContacts {
  items: Contact[];
  page: number;
  pageSize: number;
  total: number;
}

export interface CreateLeadPayload {
  contactId: string;
  ownerId: string;
  territory: Territory;
  title: string;
  amount: number;
  currency?: string;
  notes?: string;
}

export interface LeadPatchPayload {
  title?: string;
  notes?: string;
  probability?: number;
  stage?: LeadStatus;
  status?: LeadStatus;
  reminder?: {
    nextAt: string | null;
    snoozedUntil: string | null;
  } | null;
  timeline?: Array<{
    id: string;
    at: string;
    channel: 'CALL' | 'MESSAGE' | 'VISIT' | 'EMAIL';
    summary: string;
    meta?: Record<string, unknown>;
  }>;
  value?: number;
  amount?: number;
}

export interface OrderLinePayload {
  id: string;
  orderId?: string;
  sku: string;
  name?: string;
  quantity: number;
  unitPrice: number;
}

export interface OrderCreatePayload {
  contactId: string;
  ownerId: string;
  territory: Territory;
  status: OrderStatus;
  orderDate?: string;
  lines: OrderLinePayload[];
}

export interface CreatePipelineEntryPayload {
  pipeline: PipelineType;
  contactId: string;
  ownerId: string;
  title?: string;
  amount?: number;
  territory?: Territory;
  expectedValue?: number;
}

export interface UpdatePullPipelineStagePayload {
  itemId: string;
  status: PullPipelineStatus;
}

export interface PromoteLeadPayload {
  leadId: string;
  targetStatus?: PullPipelineStatus;
}

export interface CreateJournalEntryPayload {
  accountId: string;
  eventType: JournalEventType;
  pipeline?: PipelineType;
  payload?: JournalPayload;
  notes?: string;
}

export type PostJournalPayload = CreateJournalEntryPayload;

export interface GetJournalParams {
  accountId?: string;
  pipeline?: PipelineType;
  limit?: number;
}

export interface GetRecommendationsParams {
  accountId?: string;
  pipeline?: PipelineType;
  territory?: TerritoryFilter;
  limit?: number;
}
