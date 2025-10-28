import axios from 'axios';
import type { AxiosInstance } from 'axios';
import { mockApi, setMockUserRole } from './mock';
import type {
  AccountSnapshot,
  CategoryMixRow,
  CohortRetentionRow,
  Contact,
  Interaction,
  JournalEntry,
  KpiValue,
  Lead,
  LeadStatus,
  Order,
  PipelineMetricSnapshot,
  PipelineSummary,
  PipelineType,
  PivotQuery,
  PivotResult,
  PullPipelineItem,
  type PullPipelineStatus,
  PullPipelineMetricsSnapshot,
  PullPipelineSummary,
  Recommendation,
  RfmMixSegment,
  SeasonalityEntry,
  Territory,
  TerritoryPerformance,
  TrendPoint,
  UserRole,
} from '../types';
import type {
  AnalyticsFilterParams,
  CohortScope,
  ContactFilters,
  CreateLeadPayload,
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
  ContactMembershipResponse,
  CreateMembershipResponse,
  CreateContactMembershipPayload,
  PipelineTransitionResponse,
  type MembershipInfo,
} from './api-types';
import { normalizeStageToBE, normalizeStageToFE } from '../domain/pipeline/rules';

const BASE_URL = import.meta.env.VITE_API_URL ?? '/api';
const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true';

const httpClient: AxiosInstance = axios.create({
  baseURL: BASE_URL,
  timeout: 10_000,
  headers: { 'Content-Type': 'application/json' },
});

// ANCHOR: API_HEADERS_BEGIN
const resolveActorId = (): string => {
  if (typeof window !== 'undefined' && window.localStorage) {
    const stored = window.localStorage.getItem('actorId');
    if (stored && stored.trim()) {
      return stored;
    }
  }
  return 'usr_123';
};

httpClient.interceptors.request.use((config) => {
  const headers = config.headers ?? {};
  const actorId = resolveActorId();
  if (actorId && !headers['X-Actor-Id']) {
    headers['X-Actor-Id'] = actorId;
  }
  config.headers = headers;
  return config;
});
// ANCHOR: API_HEADERS_END

const isNotFoundError = (error: unknown): boolean => axios.isAxiosError(error) && error.response?.status === 404;

export const isRetryablePipelineError = (error: unknown): boolean => {
  if (!axios.isAxiosError(error)) {
    return false;
  }
  if (!error.response) {
    return true;
  }
  const status = error.response.status;
  return status === 409;
};

const EMPTY_PUSH_SUMMARY: PipelineSummary = {
  totalLeads: 0,
  weightedPipeline: 0,
  forecastNext90Days: 0,
  stageCounts: {
    NUOVI: 0,
    QUALIFICATI: 0,
    PROPOSTA: 0,
    NEGOZIAZIONE: 0,
    ATTIVO: 0,
    PERSO: 0,
  },
};

const EMPTY_PULL_SUMMARY: PullPipelineSummary = {
  totalClients: 0,
  fulfilledRatio: 0,
  openOrders: 0,
  stageCounts: {
    NUOVO_ORDINE: 0,
    IN_LAVORAZIONE: 0,
    EVASO: 0,
    NON_EVASO: 0,
  },
};

const normalizeStageInput = (pipeline: PipelineType, stage?: string | null): string | null | undefined => {
  if (typeof stage !== 'string' || stage.trim() === '') {
    return stage ?? undefined;
  }
  return normalizeStageToBE(pipeline, stage);
};

const normalizeStageOutput = (
  pipeline: PipelineType | null | undefined,
  stage?: string | null,
): string | null => {
  if (!pipeline || !stage) {
    return stage ?? null;
  }
  return normalizeStageToFE(pipeline, stage);
};

const normalizeMembershipResponse = (membership: ContactMembershipResponse): ContactMembershipResponse => {
  const pipeline = membership.pipeline ?? null;
  const normalizedStage = normalizeStageOutput(pipeline, membership.stage);
  return { ...membership, stage: normalizedStage };
};

const normalizePullStatus = (status: string): PullPipelineStatus => {
  return normalizeStageToFE('PULL', status) as PullPipelineStatus;
};

const withNormalizedPullStatus = <T extends { status: string }>(item: T): T => ({
  ...item,
  status: normalizePullStatus(item.status),
});

const normalizeLeadStage = (lead: Lead): Lead => ({
  ...lead,
  status: normalizeStageToFE('PUSH', lead.status) as LeadStatus,
});

const normalizeLeadPatchPayload = (payload: LeadPatchPayload): LeadPatchPayload => {
  const next: LeadPatchPayload = { ...payload };
  if (typeof payload.stage === 'string' && payload.stage.trim() !== '') {
    next.stage = (normalizeStageInput('PUSH', payload.stage) ?? payload.stage) as LeadStatus;
  }
  if (typeof payload.status === 'string' && payload.status.trim() !== '') {
    next.status = (normalizeStageInput('PUSH', payload.status) ?? payload.status) as LeadStatus;
  }
  return next;
};

const normalizeMembershipInfo = (membership?: MembershipInfo | null): MembershipInfo | null | undefined => {
  if (membership === undefined) {
    return undefined;
  }
  if (membership === null) {
    return null;
  }
  return {
    ...membership,
    stage: normalizeStageOutput(membership.pipeline, membership.stage) ?? membership.stage,
  };
};

const normalizeCreateMembershipResponse = (
  response: CreateMembershipResponse,
): CreateMembershipResponse => {
  const base = normalizeMembershipResponse(response);
  return {
    ...response,
    ...base,
    membership: normalizeMembershipInfo(response.membership),
    lead: response.lead ? normalizeLeadStage(response.lead) : response.lead,
    pullItem: response.pullItem ? withNormalizedPullStatus(response.pullItem) : response.pullItem,
  };
};

export const setApiUserRole = (role: UserRole | null | undefined) => {
  if (role) {
    httpClient.defaults.headers.common['X-Role'] = role.toUpperCase();
  } else {
    delete httpClient.defaults.headers.common['X-Role'];
  }
  setMockUserRole(role ?? null);
};

type HttpMethod = 'get' | 'post' | 'put' | 'patch' | 'delete';

type QueryRecord = Record<string, string | number | boolean | undefined>;

type WithMetricKeys = QueryRecord & { metricKeys?: string };

export type PipelineTransitionRequest = {
  contactId: string;
  pipeline: 'PUSH' | 'PULL';
  target: string;
  reason?: string | null;
  note?: string | null;
  clientType?: string | null;
};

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

const generateIdempotencyKey = () => {
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }
  return Math.random().toString(36).slice(2, 10);
};

// ANCHOR: API_IDEMPOTENCY_BEGIN
const withIdempotencyKey = <TBody = unknown>(config: RequestConfig<TBody>): RequestConfig<TBody> => {
  const headers = { ...(config.headers ?? {}) };
  if (!headers['Idempotency-Key']) {
    headers['Idempotency-Key'] = generateIdempotencyKey();
  }
  return { ...config, headers };
};

const requestWithIdempotency = async <TResponse, TBody = unknown>(
  config: RequestConfig<TBody>,
): Promise<TResponse> => {
  return await request<TResponse, TBody>(withIdempotencyKey(config));
};
// ANCHOR: API_IDEMPOTENCY_END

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

const serializeJournalParams = (params: GetJournalParams): QueryRecord => {
  const query: QueryRecord = {};
  if (params.contactId) {
    query.contact_id = params.contactId;
  }
  if (params.pipeline) {
    query.pipeline_type = params.pipeline;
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

const getContactMembershipRequest = (contactId: string) =>
  request<ContactMembershipResponse>({
    method: 'get',
    url: `/crm/contacts/${encodeURIComponent(contactId)}/pipeline-membership`,
  });

const createContactMembershipRequest = (
  contactId: string,
  payload: CreateContactMembershipPayload,
) =>
  requestWithIdempotency<CreateMembershipResponse, CreateContactMembershipPayload>({
    method: 'post',
    url: `/crm/contacts/${encodeURIComponent(contactId)}/pipeline-membership`,
    data: {
      ...payload,
      stage:
        payload.stage === null
          ? null
          : normalizeStageInput(payload.pipeline, payload.stage ?? undefined) ?? undefined,
    },
  });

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
  getContact: (contactId: string) =>
    call<Contact>(
      () => mockApi.getContact(contactId),
      () => request<Contact>({ method: 'get', url: `/crm/contacts/${encodeURIComponent(contactId)}` }),
    ),
  // ANCHOR: API_RULES_FETCH_BEGIN
  getPipelineRules: () =>
    call(
      () => mockApi.getPipelineRules(),
      () =>
        request<{
          allowedTransitions?: Record<string, unknown>;
          advanceReasons?: Record<string, string[]>;
          archiveReasons?: Record<string, string[]>;
          clientTypes?: string[];
        }>({
          method: 'get',
          url: '/pipeline/rules',
        }),
    ),
  // ANCHOR: API_RULES_FETCH_END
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
      async () => (await mockApi.getLeads(params ?? {})).map(normalizeLeadStage),
      async () => {
        const httpParams = params
          ? {
              ...params,
              stage: params.stage ? normalizeStageInput('PUSH', params.stage) ?? params.stage : undefined,
              territory: params.territory ? normalizeTerritory(params.territory) : undefined,
            }
          : undefined;
        const leads = await request<Lead[]>({
          method: 'get',
          url: '/crm/leads',
          params: httpParams,
        });
        return leads.map(normalizeLeadStage);
      },
    ),
  getLead: (leadId: string) =>
    call<Lead>(
      async () => normalizeLeadStage(await mockApi.getLead(leadId)),
      async () => normalizeLeadStage(await request<Lead>({ method: 'get', url: `/crm/leads/${leadId}` })),
    ),
  createLead: (payload: CreateLeadPayload) =>
    call<Lead>(
      async () => normalizeLeadStage(await mockApi.createLead(payload)),
      async () =>
        normalizeLeadStage(
          await request<Lead, CreateLeadPayload>({
            method: 'post',
            url: '/crm/leads',
            data: payload,
          }),
        ),
    ),
  updateLead: (leadId: string, payload: LeadPatchPayload) =>
    call<Lead>(
      async () => normalizeLeadStage(await mockApi.updateLead(leadId, payload)),
      async () =>
        normalizeLeadStage(
          await request<Lead, LeadPatchPayload>({
            method: 'patch',
            url: `/crm/leads/${leadId}`,
            data: normalizeLeadPatchPayload(payload),
          }),
        ),
    ),
  updateLeadStage: (leadId: string, stage: LeadStatus) =>
    call<Lead>(
      async () => normalizeLeadStage(await mockApi.updateLeadStage(leadId, stage)),
      async () =>
        normalizeLeadStage(
          await request<Lead, { stage: LeadStatus }>({
            method: 'patch',
            url: `/crm/leads/${leadId}/stage`,
            data: { stage: normalizeStageInput('PUSH', stage) ?? stage },
          }),
        ),
    ),
  getPipelineSummary: (arg: PipelineType | AnalyticsFilterParams = 'PUSH') =>
    call<PipelineSummary | PullPipelineSummary>(
      () => mockApi.getPipelineSummary(arg as any),
      async () => {
        try {
          if (typeof arg === 'string') {
            return await request<PipelineSummary | PullPipelineSummary>({
              method: 'get',
              url: '/analytics/pipeline-summary',
              params: { pipeline: arg },
            });
          }
          return await request<PipelineSummary>({
            method: 'get',
            url: '/analytics/pipeline-summary',
            params: serializeAnalyticsParams(arg),
          });
        } catch (error) {
          if (isNotFoundError(error)) {
            const pipelineType =
              typeof arg === 'string'
                ? arg
                : typeof arg === 'object' && arg && 'pipeline' in arg && arg.pipeline === 'PULL'
                ? 'PULL'
                : 'PUSH';
            return pipelineType === 'PULL' ? { ...EMPTY_PULL_SUMMARY } : { ...EMPTY_PUSH_SUMMARY };
          }
          throw error;
        }
      },
    ),
  getPipelineMetrics: (arg: PipelineType | AnalyticsFilterParams = 'PUSH') =>
    call<PipelineMetricSnapshot[] | PullPipelineMetricsSnapshot[]>(
      () => mockApi.getPipelineMetrics(arg as any) as Promise<PipelineMetricSnapshot[] | PullPipelineMetricsSnapshot[]>,
      async () => {
        try {
          if (typeof arg === 'string') {
            return await request<PipelineMetricSnapshot[] | PullPipelineMetricsSnapshot[]>({
              method: 'get',
              url: '/analytics/pipeline-metrics',
              params: { pipeline: arg },
            });
          }
          return await request<PipelineMetricSnapshot[]>({
            method: 'get',
            url: '/analytics/pipeline-metrics',
            params: serializeAnalyticsParams(arg),
          });
        } catch (error) {
          if (isNotFoundError(error)) {
            return [];
          }
          throw error;
        }
      },
    ),
  getLeadsByStage: (stage: LeadStatus) =>
    call<Lead[]>(
      async () => (await mockApi.getLeads({ stage })).map(normalizeLeadStage),
      async () => {
        try {
          const leads = await request<Lead[]>({
            method: 'get',
            url: '/crm/leads',
            params: { stage: normalizeStageInput('PUSH', stage) ?? stage },
          });
          return leads.map(normalizeLeadStage);
        } catch (error) {
          if (isNotFoundError(error)) {
            return [];
          }
          throw error;
        }
      },
    ),
  transitionPipelineStage: (payload: PipelineTransitionRequest) =>
    call<PipelineTransitionResponse>(
      () => mockApi.transitionPipelineStage(payload),
      () =>
        requestWithIdempotency<PipelineTransitionResponse, {
          contact_id: string;
          pipeline_type: PipelineType;
          to_stage: string;
        }>({
          method: 'post',
          url: '/pipeline/transition',
          data: {
            contact_id: payload.contactId,
            pipeline_type: payload.pipeline,
            to_stage: normalizeStageInput(payload.pipeline, payload.target) ?? payload.target,
          },
        }),
    ),
  getPullPipelineItems: (params?: { status?: PullPipelineItem['status'] }) =>
    call<PullPipelineItem[]>(
      async () => (await mockApi.getPullPipelineItems(params)).map(withNormalizedPullStatus),
      async () => {
        try {
          const statusParam = params?.status
            ? normalizeStageInput('PULL', params.status) ?? params.status
            : undefined;
          const items = await request<PullPipelineItem[]>({
            method: 'get',
            url: '/crm/pipeline/pull',
            params: params?.status ? { status: statusParam } : undefined,
          });
          const normalized = items.map(withNormalizedPullStatus);
          if (params?.status) {
            return normalized.filter((item) => item.status === params.status);
          }
          return normalized;
        } catch (error) {
          if (isNotFoundError(error)) {
            return [];
          }
          throw error;
        }
      },
    ),
  updatePullPipelineStage: (payload: UpdatePullPipelineStagePayload) =>
    call<PullPipelineItem>(
      async () => withNormalizedPullStatus(await mockApi.updatePullPipelineStage(payload)),
      () =>
        request<PullPipelineItem, UpdatePullPipelineStagePayload>({
          method: 'patch',
          url: `/crm/pipeline/pull/${payload.itemId}`,
          data: {
            ...payload,
            status: normalizeStageInput('PULL', payload.status) ?? payload.status,
          },
        }).then(withNormalizedPullStatus),
    ),
  promoteLead: (payload: PromoteLeadPayload) =>
    call<{ lead: Lead; item: PullPipelineItem }>(
      async () => {
        const response = await mockApi.promoteLead(payload);
        return { ...response, item: withNormalizedPullStatus(response.item), lead: normalizeLeadStage(response.lead) };
      },
      () =>
        requestWithIdempotency<{ lead: Lead; item: PullPipelineItem }, { leadId: string; targetStatus?: string }>({
          method: 'post',
          url: '/crm/pipeline/promote',
          data: {
            ...payload,
            targetStatus: payload.targetStatus
              ? normalizeStageInput('PULL', payload.targetStatus) ?? payload.targetStatus
              : payload.targetStatus,
          },
        }).then((response) => ({
          ...response,
          lead: normalizeLeadStage(response.lead),
          item: withNormalizedPullStatus(response.item),
        })),
    ),
  createContactMembership: (contactId: string, payload: CreateContactMembershipPayload) =>
    call<CreateMembershipResponse>(
      async () => normalizeCreateMembershipResponse(await mockApi.createContactMembership(contactId, payload)),
      async () => normalizeCreateMembershipResponse(await createContactMembershipRequest(contactId, payload)),
    ),
  promoteToPull: (payload: PromotionRequest) =>
    call<PromotionResponse>(
      () => mockApi.promoteToPull(payload),
      () =>
        requestWithIdempotency<PromotionResponse, PromotionRequest>({
          method: 'post',
          url: '/crm/pipeline/promote',
          data: payload,
        }),
    ),
  archiveContact: (contactId: string, payload: ArchiveRequest) =>
    call<ArchiveResponse>(
      () => mockApi.archiveContact(contactId, payload),
      () =>
        requestWithIdempotency<ArchiveResponse, ArchiveRequest>({
          method: 'post',
          url: `/crm/contacts/${encodeURIComponent(contactId)}/archive`,
          data: payload,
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
  getContactMembership: (contactId: string) =>
    call<ContactMembershipResponse>(
      async () => normalizeMembershipResponse(await mockApi.getContactMembership(contactId)),
      async () => normalizeMembershipResponse(await getContactMembershipRequest(contactId)),
    ),
};

export const { createContactMembership, getContactMembership, archiveContact } = Api;

export { httpClient };

export type {
  ContactFilters,
  PaginatedContacts,
  CreateLeadPayload,
  LeadPatchPayload,
  OrderCreatePayload,
};
