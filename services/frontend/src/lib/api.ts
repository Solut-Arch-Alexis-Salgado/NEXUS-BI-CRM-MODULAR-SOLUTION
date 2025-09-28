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
  Territory,
} from '../types';
import type {
  KpiValue,
  PipelineMetricSnapshot,
  TerritoryPerformance,
} from '../types';
import type {
  ContactFilters,
  PaginatedContacts,
  CreateLeadPayload,
  LeadPatchPayload,
  OrderCreatePayload,
} from './api-types';

const BASE_URL = import.meta.env.VITE_API_URL ?? '/api';
const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true';

const httpClient: AxiosInstance = axios.create({
  baseURL: BASE_URL,
  timeout: 10_000,
  headers: { 'Content-Type': 'application/json' },
});

type HttpMethod = 'get' | 'post' | 'put' | 'patch' | 'delete';

interface RequestConfig<TBody = unknown> {
  method: HttpMethod;
  url: string;
  params?: Record<string, unknown>;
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

const serializeContactFilters = (filters: ContactFilters) => {
  const params: Record<string, unknown> = {};
  if (filters.q) params.q = filters.q;
  if (filters.region) params.region = filters.region;
  if (filters.province) params.province = filters.province;
  if (filters.tags?.length) params.tags = filters.tags;
  if (filters.segment) params['rfm.segment'] = filters.segment;
  if (filters.clusterClienti) params['clusters.clienti'] = filters.clusterClienti;
  if (filters.clusterProdotti) params['clusters.prodotti'] = filters.clusterProdotti;
  if (filters.ownerId) params.ownerId = filters.ownerId;
  if (filters.territory && filters.territory !== 'ALL') params.territory = filters.territory;
  if (filters.page) params.page = filters.page;
  if (filters.pageSize) params.pageSize = filters.pageSize;
  if (filters.sort) params.sort = filters.sort;
  return params;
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
    call<Contact>(() => mockApi.createContact(payload), () => request<Contact, Partial<Contact>>({ method: 'post', url: '/crm/contacts', data: payload })),
  getLeads: (params?: GetLeadsParams) =>
    call<Lead[]>(
      () => mockApi.getLeads(params ?? {}),
      () => request<Lead[]>({ method: 'get', url: '/crm/leads', params }),
    ),
  getLead: (leadId: string) =>
    call<Lead>(() => mockApi.getLead(leadId), () => request<Lead>({ method: 'get', url: `/crm/leads/${leadId}` })),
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
  getOrders: () => call<Order[]>(() => mockApi.getOrders(), () => request<Order[]>({ method: 'get', url: '/crm/orders' })),
  createOrder: (payload: OrderCreatePayload) =>
    call<Order>(
      () => mockApi.createOrder(payload),
      () => request<Order, OrderCreatePayload>({ method: 'post', url: '/crm/orders', data: payload }),
    ),
  getInteractions: () => request<Interaction[]>({ method: 'get', url: '/crm/interactions' }),
  getAccountSnapshots: () =>
    call<AccountSnapshot[]>(
      () => mockApi.getAccountSnapshots(),
      () => request<AccountSnapshot[]>({ method: 'get', url: '/crm/accounts/snapshots' }),
    ),
  getKpis: () => call<KpiValue[]>(() => mockApi.getKpis(), () => request<KpiValue[]>({ method: 'get', url: '/analytics/kpis' })),
  getPipelineMetrics: () =>
    call<PipelineMetricSnapshot[]>(
      () => mockApi.getPipelineMetrics(),
      () => request<PipelineMetricSnapshot[]>({ method: 'get', url: '/analytics/pipeline-metrics' }),
    ),
  getPipelineSummary: () =>
    call<PipelineSummary>(
      () => mockApi.getPipelineSummary(),
      () => request<PipelineSummary>({ method: 'get', url: '/analytics/pipeline-summary' }),
    ),
  getTerritoryPerformance: () =>
    call<TerritoryPerformance[]>(
      () => mockApi.getTerritoryPerformance(),
      () => request<TerritoryPerformance[]>({ method: 'get', url: '/analytics/territory-performance' }),
    ),
  getTopCustomers: () =>
    call(() => mockApi.getTopCustomers(), () => request({ method: 'get', url: '/analytics/top-customers' })),
  getTopProducts: () =>
    call(() => mockApi.getTopProducts(), () => request({ method: 'get', url: '/analytics/top-products' })),
  getMix: () => call(() => mockApi.getMix(), () => request({ method: 'get', url: '/analytics/mix' })),
  getTrend: () => call(() => mockApi.getTrend(), () => request({ method: 'get', url: '/analytics/trend' })),
  getSeasonality: () =>
    call(() => mockApi.getSeasonality(), () => request({ method: 'get', url: '/analytics/seasonality' })),
  getCohort: () => call(() => mockApi.getCohort(), () => request({ method: 'get', url: '/analytics/cohort' })),
};

export type { ContactFilters, PaginatedContacts, CreateLeadPayload, LeadPatchPayload, OrderCreatePayload } from './api-types';
