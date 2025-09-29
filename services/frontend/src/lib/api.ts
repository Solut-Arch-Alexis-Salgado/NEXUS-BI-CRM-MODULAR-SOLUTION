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
  KpiValue,
} from '../types';
import type {
  AnalyticsFilterParams,
  ContactFilters,
  CreateLeadPayload,
  GetAccountSnapshotsParams,
  GetKpisParams,
  GetPivotParams,
  LeadPatchPayload,
  OrderCreatePayload,
  PaginatedContacts,
} from './api-types';

const BASE_URL = import.meta.env.VITE_API_URL ?? '/api';
const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true';

const httpClient: AxiosInstance = axios.create({
  baseURL: BASE_URL,
  timeout: 10_000,
  headers: { 'Content-Type': 'application/json' },
});

type HttpMethod = 'get' | 'post' | 'put' | 'patch' | 'delete';

type QueryRecord = Record<string, string | number | boolean | undefined>;

type WithMetricKeys = QueryRecord & { metricKeys?: string };

interface RequestConfig<TBody = unknown> {
  method: HttpMethod;
  url: string;
  params?: QueryRecord | WithMetricKeys;
  data?: TBody;
}

async function request<TResponse, TBody = unknown>(config: RequestConfig<TBody>): Promise<TResponse> {
  const { method, url, params, data } = config;
  const response = await httpClient.request<TResponse>({ method, url, params, data });
  return response.data;
}

const call = async <T>(mockFn: () => Promise<T> | T, httpFn: () => Promise<T>): Promise<T> => {
  if (USE_MOCK) {
    return await mockFn();
  }
  return await httpFn();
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
  getPipelineMetrics: (params?: AnalyticsFilterParams) =>
    call<PipelineMetricSnapshot[]>(
      () => mockApi.getPipelineMetrics(params ?? {}),
      () =>
        request<PipelineMetricSnapshot[]>({
          method: 'get',
          url: '/analytics/pipeline-metrics',
          params: serializeAnalyticsParams(params),
        }),
    ),
  getPipelineSummary: (params?: AnalyticsFilterParams) =>
    call<PipelineSummary>(
      () => mockApi.getPipelineSummary(params ?? {}),
      () =>
        request<PipelineSummary>({
          method: 'get',
          url: '/analytics/pipeline-summary',
          params: serializeAnalyticsParams(params),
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
    call(
      () => mockApi.getMix(params ?? {}),
      () =>
        request({
          method: 'get',
          url: '/analytics/mix',
          params: serializeAnalyticsParams(params),
        }),
    ),
  getTrend: (params?: AnalyticsFilterParams) =>
    call(
      () => mockApi.getTrend(params ?? {}),
      () =>
        request({
          method: 'get',
          url: '/analytics/trend',
          params: serializeAnalyticsParams(params),
        }),
    ),
  getSeasonality: (params?: AnalyticsFilterParams) =>
    call(
      () => mockApi.getSeasonality(params ?? {}),
      () =>
        request({
          method: 'get',
          url: '/analytics/seasonality',
          params: serializeAnalyticsParams(params),
        }),
    ),
  getCohort: (params?: AnalyticsFilterParams) =>
    call(
      () => mockApi.getCohort(params ?? {}),
      () =>
        request({
          method: 'get',
          url: '/analytics/cohort',
          params: serializeAnalyticsParams(params),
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
};

export type {
  ContactFilters,
  PaginatedContacts,
  CreateLeadPayload,
  LeadPatchPayload,
  OrderCreatePayload,
};
