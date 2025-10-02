import axios from 'axios';
import type { AxiosInstance } from 'axios';
import { mockApi } from './mock';
import type {
  AccountSnapshot,
  Contact,
  Interaction,
  Lead,
  LeadStatus,
  Order,
  PipelineSummary,
  PivotQuery,
  PivotResult,
  Territory,
  TerritoryPerformance,
  PipelineMetricSnapshot,
  PullPipelineItem,
  PullPipelineMetricsSnapshot,
  PullPipelineSummary,
  PullPipelineStatus,
  PipelineType,
  KpiValue,
  TrendPoint,
  SeasonalityEntry,
  CategoryMixRow,
  RfmMixSegment,
  CohortRetentionRow,
  JournalEntry,
  Recommendation,
} from '../types';
import type {
  AnalyticsFilterParams,
  CohortScope,
  ContactFilters,
  CreateLeadPayload,
  CreatePipelineEntryPayload,
  GetAccountSnapshotsParams,
  GetKpisParams,
  GetPivotParams,
  LeadPatchPayload,
  OrderCreatePayload,
  PaginatedContacts,
  PromoteLeadPayload,
  UpdatePullPipelineStagePayload,
  PostJournalEventPayload,
  GetJournalParams,
  GetRecommendationsParams,
  PromotionRequest,
  PromotionResponse,
  ArchiveRequest,
  ArchiveResponse,
  PermissionFlags,
  MembershipResponse,
  PipelineTransitionRequest,
  PipelineTransitionResponse,
} from './api-types';

const BASE_URL = import.meta.env.VITE_API_URL ?? '/api';
const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true';

const httpClient: AxiosInstance = axios.create({
  baseURL: BASE_URL,
  timeout: 10_000,
  headers: { 'Content-Type': 'application/json' },
});

export const setApiUserRole = (role: string | null | undefined) => {
  if (role) {
    httpClient.defaults.headers.common['X-Role'] = role.toUpperCase();
    return;
  }
  delete httpClient.defaults.headers.common['X-Role'];
};

type HttpMethod = 'get' | 'post' | 'put' | 'patch' | 'delete';

type QueryRecord = Record<string, string | number | boolean | undefined>;

type WithMetricKeys = QueryRecord & { metricKeys?: string };

interface RequestConfig<TBody = unknown> {
  method: HttpMethod;
  url: string;
  params?: QueryRecord | WithMetricKeys;
  data?: TBody;
  headers?: Record<string, string>;
}

async function request<TResponse, TBody = unknown>(config: RequestConfig<TBody>): Promise<TResponse> {
  const { method, url, params, data, headers } = config;
  const response = await httpClient.request<TResponse>({ method, url, params, data, headers });
  return response.data;
}

const call = async <T>(mockFn: () => Promise<T> | T, httpFn: () => Promise<T>): Promise<T> => {
  if (USE_MOCK) {
    return await mockFn();
  }
  return await httpFn();
};

const generateIdempotencyKey = (): string => {
  const cryptoRef = globalThis.crypto;
  if (cryptoRef && typeof cryptoRef.randomUUID === 'function') {
    return cryptoRef.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
};

const normalizeTerritory = (territory?: string) => (territory === 'ALL' ? undefined : territory);

const serializeContactFilters = (filters: ContactFilters): QueryRecord => {
  const params: QueryRecord = {};
  if (filters.q) params.q = filters.q;
  if (filters.region) params.region = filters.region;
  if (filters.province) params.province = filters.province;
  if (filters.tags?.length) params.tags = filters.tags.join(',');
  if (filters.segment) params['rfm.segment'] = filters.segment;
  if (filters.clusterClienti) params['clusters.clienti'] = filters.clusterClienti;
  if (filters.clusterProdotti) params['clusters.prodotti'] = filters.clusterProdotti;
  if (filters.ownerId) params.ownerId = filters.ownerId;
  if (filters.territory && filters.territory !== 'ALL') params.territory = filters.territory;
  if (typeof filters.page === 'number') params.page = filters.page;
  if (typeof filters.pageSize === 'number') params.pageSize = filters.pageSize;
  if (filters.sort) params.sort = filters.sort;
  return params;
};

const serializeAnalyticsParams = (params?: AnalyticsFilterParams): QueryRecord => {
  if (!params) {
    return {};
  }
  const result: QueryRecord = {};
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null) {
      return;
    }
    if (key === 'metricKeys') {
      return;
    }
    if (key === 'territory' && value === 'ALL') {
      return;
    }
    if (Array.isArray(value)) {
      if (value.length) {
        result[key] = value.join(',');
      }
      return;
    }
    result[key] = value as string | number | boolean;
  });
  return result;
};

const serializeJournalParams = (params: GetJournalParams): QueryRecord => {
  const query: QueryRecord = {};
  if (params.contactId) {
    query.contactId = params.contactId;
  }
  if (params.pipeline) {
    query.pipeline = params.pipeline;
  }
  if (typeof params.limit === 'number') {
    query.limit = params.limit;
  }
  return query;
};

const serializeRecommendationsParams = (params: GetRecommendationsParams): QueryRecord => {
  const query: QueryRecord = {};
  if (params.accountId) {
    query.accountId = params.accountId;
  }
  if (params.pipeline) {
    query.pipeline = params.pipeline;
  }
  if (params.territory && params.territory !== 'ALL') {
    query.territory = params.territory;
  }
  if (typeof params.limit === 'number') {
    query.limit = params.limit;
  }
  return query;
};

const serializeKpiParams = (params?: GetKpisParams): WithMetricKeys => {
  const base = serializeAnalyticsParams(params);
  const serialized: WithMetricKeys = { ...base };
  if (params?.metricKeys?.length) {
    serialized.metricKeys = params.metricKeys.join(',');
  }
  return serialized;
};

export interface GetLeadsParams {
  ownerId?: string;
  territory?: Territory;
  stage?: LeadStatus;
  q?: string;
}

export const Api = {
  getContacts: (filters: ContactFilters = {}) =>
    call<PaginatedContacts>(
      () => mockApi.getContacts(filters),
      () =>
        request<PaginatedContacts>({
          method: 'get',
          url: '/crm/contacts',
          params: serializeContactFilters(filters),
        }),
    ),
  createContact: (payload: Partial<Contact>) =>
    call<Contact>(
      () => mockApi.createContact(payload),
      () =>
        request<Contact, Partial<Contact>>({
          method: 'post',
          url: '/crm/contacts',
          data: payload,
        }),
    ),
  getLeads: (params?: GetLeadsParams) =>
    call<Lead[]>(
      () => mockApi.getLeads(params ?? {}),
      () =>
        request<Lead[]>({
          method: 'get',
          url: '/crm/leads',
          params: params
            ? {
                ...params,
                territory: params.territory ? normalizeTerritory(params.territory) : undefined,
              }
            : undefined,
        }),
    ),
  getLead: (leadId: string) =>
    call<Lead>(
      () => mockApi.getLead(leadId),
      () => request<Lead>({ method: 'get', url: `/crm/leads/${leadId}` }),
    ),
  createLead: (payload: CreateLeadPayload) =>
    call<Lead>(
      () => mockApi.createLead(payload),
      () =>
        request<Lead, CreateLeadPayload>({
          method: 'post',
          url: '/crm/leads',
          data: payload,
        }),
    ),
  updateLead: (leadId: string, payload: LeadPatchPayload) =>
    call<Lead>(
      () => mockApi.updateLead(leadId, payload),
      () =>
        request<Lead, LeadPatchPayload>({
          method: 'patch',
          url: `/crm/leads/${leadId}`,
          data: payload,
        }),
    ),
  updateLeadStage: (leadId: string, stage: LeadStatus) =>
    call<Lead>(
      () => mockApi.updateLeadStage(leadId, stage),
      () =>
        request<Lead, { stage: LeadStatus }>({
          method: 'patch',
          url: `/crm/leads/${leadId}/stage`,
          data: { stage },
        }),
    ),
  getPipelineSummary: (arg: PipelineType | AnalyticsFilterParams = 'PUSH') =>
    call<PipelineSummary | PullPipelineSummary>(
      () => mockApi.getPipelineSummary(arg as any),
      () => {
        if (typeof arg === 'string') {
          return request<PipelineSummary | PullPipelineSummary>({
            method: 'get',
            url: '/analytics/pipeline-summary',
            params: { pipeline: arg },
          });
        }
        return request<PipelineSummary>({
          method: 'get',
          url: '/analytics/pipeline-summary',
          params: serializeAnalyticsParams(arg),
        });
      },
    ),
  getPipelineMetrics: (arg: PipelineType | AnalyticsFilterParams = 'PUSH') =>
    call<PipelineMetricSnapshot[] | PullPipelineMetricsSnapshot[]>(
      () => mockApi.getPipelineMetrics(arg as any) as Promise<PipelineMetricSnapshot[] | PullPipelineMetricsSnapshot[]>,
      () => {
        if (typeof arg === 'string') {
          return request<PipelineMetricSnapshot[] | PullPipelineMetricsSnapshot[]>({
            method: 'get',
            url: '/analytics/pipeline-metrics',
            params: { pipeline: arg },
          });
        }
        return request<PipelineMetricSnapshot[]>({
          method: 'get',
          url: '/analytics/pipeline-metrics',
          params: serializeAnalyticsParams(arg),
        });
      },
    ),
  getPullPipelineItems: (params?: { status?: PullPipelineStatus }) =>
    call<PullPipelineItem[]>(
      () => mockApi.getPullPipelineItems(params),
      () =>
        request<PullPipelineItem[]>({
          method: 'get',
          url: '/crm/pipeline/pull',
          params: params?.status ? { status: params.status } : undefined,
        }),
    ),
  updatePullPipelineStage: (payload: UpdatePullPipelineStagePayload) =>
    call<PullPipelineItem>(
      () => mockApi.updatePullPipelineStage(payload),
      () =>
        request<PullPipelineItem, UpdatePullPipelineStagePayload>({
          method: 'patch',
          url: `/crm/pipeline/pull/${payload.itemId}`,
          data: payload,
        }),
    ),
  createPipelineEntry: (payload: CreatePipelineEntryPayload) =>
    call<{ pipeline: PipelineType; lead?: Lead; item?: PullPipelineItem }>(
      () => mockApi.createPipelineEntry(payload),
      () =>
        request<{ pipeline: PipelineType; lead?: Lead; item?: PullPipelineItem }, CreatePipelineEntryPayload>({
          method: 'post',
          url: '/crm/pipeline',
          data: payload,
        }),
    ),
  promoteLead: (payload: PromoteLeadPayload) =>
    call<{ lead: Lead; item: PullPipelineItem }>(
      () => mockApi.promoteLead(payload),
      () =>
        request<{ lead: Lead; item: PullPipelineItem }, PromoteLeadPayload>({
          method: 'post',
          url: '/crm/pipeline/promote',
          data: payload,
        }),
    ),
  promoteToPull: (payload: PromotionRequest) =>
    call<PromotionResponse>(
      () => mockApi.promoteToPull(payload),
      () =>
        request<PromotionResponse, PromotionRequest>({
          method: 'post',
          url: '/crm/pipeline/promote',
          data: payload,
        }),
    ),
  archiveLead: (payload: ArchiveRequest) =>
    call<ArchiveResponse>(
      () => mockApi.archiveLead(payload),
      () =>
        request<ArchiveResponse, ArchiveRequest>({
          method: 'post',
          url: '/crm/pipeline/archive',
          data: payload,
        }),
    ),
  transitionPipelineStage: (payload: PipelineTransitionRequest) =>
    call<PipelineTransitionResponse>(
      () => mockApi.transitionPipelineStage(payload),
      () =>
        request<PipelineTransitionResponse, PipelineTransitionRequest>({
          method: 'post',
          url: '/pipeline/transition',
          data: payload,
          headers: { 'Idempotency-Key': generateIdempotencyKey() },
        }),
    ),
  getOrders: () =>
    call<Order[]>(
      () => mockApi.getOrders(),
      () => request<Order[]>({ method: 'get', url: '/crm/orders' }),
    ),
  createOrder: (payload: OrderCreatePayload) =>
    call<Order>(
      () => mockApi.createOrder(payload),
      () => request<Order, OrderCreatePayload>({ method: 'post', url: '/crm/orders', data: payload }),
    ),
  getInteractions: () => request<Interaction[]>({ method: 'get', url: '/crm/interactions' }),
  getAccountSnapshots: (params: GetAccountSnapshotsParams = {}) =>
    call<AccountSnapshot[]>(
      () => mockApi.getAccountSnapshots(params),
      () =>
        request<AccountSnapshot[]>({
          method: 'get',
          url: '/crm/accounts/snapshots',
          params: serializeAnalyticsParams(params),
        }),
    ),
  getKpis: (params?: GetKpisParams) =>
    call<KpiValue[]>(
      () => mockApi.getKpis(params ?? {}),
      () =>
        request<KpiValue[]>({
          method: 'get',
          url: '/analytics/kpis',
          params: serializeKpiParams(params),
        }),
    ),
  getTerritoryPerformance: (params?: AnalyticsFilterParams) =>
    call<TerritoryPerformance[]>(
      () => mockApi.getTerritoryPerformance(params ?? {}),
      () =>
        request<TerritoryPerformance[]>({
          method: 'get',
          url: '/analytics/territory-performance',
          params: serializeAnalyticsParams(params),
        }),
    ),
  getTopCustomers: (params?: AnalyticsFilterParams) =>
    call(
      () => mockApi.getTopCustomers(params ?? {}),
      () =>
        request({
          method: 'get',
          url: '/analytics/top-customers',
          params: serializeAnalyticsParams(params),
        }),
    ),
  getTopProducts: (params?: AnalyticsFilterParams) =>
    call(
      () => mockApi.getTopProducts(params ?? {}),
      () =>
        request({
          method: 'get',
          url: '/analytics/top-products',
          params: serializeAnalyticsParams(params),
        }),
    ),
  getMix: (params?: AnalyticsFilterParams) =>
    call<CategoryMixRow[]>(
      () => mockApi.getMix(params ?? {}),
      () =>
        request<CategoryMixRow[]>({
          method: 'get',
          url: '/analytics/mix',
          params: serializeAnalyticsParams(params),
        }),
    ),
  getTrend: (params?: AnalyticsFilterParams) =>
    call<TrendPoint[]>(
      () => mockApi.getTrend(params ?? {}),
      () =>
        request<TrendPoint[]>({
          method: 'get',
          url: '/analytics/trend',
          params: serializeAnalyticsParams(params),
        }),
    ),
  getSeasonality: (params?: AnalyticsFilterParams) =>
    call<SeasonalityEntry[]>(
      () => mockApi.getSeasonality(params ?? {}),
      () =>
        request<SeasonalityEntry[]>({
          method: 'get',
          url: '/analytics/seasonality',
          params: serializeAnalyticsParams(params),
        }),
    ),
  getCohort: (scope: CohortScope, params?: AnalyticsFilterParams) =>
    call<CohortRetentionRow[]>(
      () => mockApi.getCohort({ ...(params ?? {}), scope }),
      () =>
        request<CohortRetentionRow[]>({
          method: 'get',
          url: '/analytics/cohort',
          params: serializeAnalyticsParams({ ...(params ?? {}), scope }),
        }),
    ),
  getRfmMix: () =>
    call<RfmMixSegment[]>(
      () => mockApi.getRfmMix(),
      () =>
        request<RfmMixSegment[]>({
          method: 'get',
          url: '/analytics/mix-rfm',
        }),
    ),
  getJournal: (params: GetJournalParams = {}) =>
    call<JournalEntry[]>(
      () => mockApi.getJournal(params),
      () =>
        request<JournalEntry[]>({
          method: 'get',
          url: '/crm/journal',
          params: Object.keys(params).length ? serializeJournalParams(params) : undefined,
        }),
    ),
  postJournalEvent: (payload: PostJournalEventPayload) =>
    call<JournalEntry>(
      () => mockApi.postJournalEvent(payload),
      () =>
        request<JournalEntry, PostJournalEventPayload>({
          method: 'post',
          url: '/crm/journal',
          data: payload,
        }),
    ),
  getRecommendations: (params: GetRecommendationsParams = {}) =>
    call<Recommendation[]>(
      () => mockApi.getRecommendations(params),
      () =>
        request<Recommendation[]>({
          method: 'get',
          url: '/analytics/recommendations',
          params: Object.keys(params).length ? serializeRecommendationsParams(params) : undefined,
        }),
    ),
  getPivot: (params: GetPivotParams) =>
    call<PivotResult>(
      () => mockApi.getPivot(params),
      () =>
        request<PivotResult, { query: PivotQuery; filters?: QueryRecord }>({
          method: 'post',
          url: '/analytics/pivot',
          data: {
            query: params.query,
            filters: params.filters ? serializeAnalyticsParams(params.filters) : undefined,
          },
        }),
    ),
  getMyPermissions: () =>
    call<PermissionFlags>(
      () => mockApi.getMyPermissions(),
      () => request<PermissionFlags>({ method: 'get', url: '/crm/permissions/me' }),
    ),
  getMembership: (contactId: string) =>
    call<MembershipResponse>(
      () => mockApi.getMembership(contactId),
      () =>
        request<MembershipResponse>({
          method: 'get',
          url: '/crm/pipeline/membership',
          params: { contactId },
        }),
    ),
};

export type {
  ContactFilters,
  PaginatedContacts,
  CreateLeadPayload,
  LeadPatchPayload,
  OrderCreatePayload,
};
