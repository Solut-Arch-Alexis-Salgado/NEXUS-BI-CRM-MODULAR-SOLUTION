import axios, { AxiosInstance } from 'axios';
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
  MetricKey,
  PipelineMetricSnapshot,
  PivotQuery,
  PivotResult,
  PivotRow,
  ScopeKey,
  SegmentKey,
  TerritoryPerformance,
} from '../types';
import { PIPELINE_STAGES } from '../types';

type QueryParams = Record<string, string | number | boolean | undefined>;

type HttpMethod = 'get' | 'post' | 'put' | 'patch' | 'delete';

interface RequestConfig<TBody = unknown> {
  method: HttpMethod;
  url: string;
  params?: QueryParams;
  data?: TBody;
}

const BASE_URL = import.meta.env.VITE_API_URL ?? '/api';

const httpClient: AxiosInstance = axios.create({
  baseURL: BASE_URL,
  timeout: 10_000,
  headers: {
    'Content-Type': 'application/json',
  },
});

const generateId = (prefix: string) => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36)}`;
};

async function request<TResponse, TBody = unknown>(config: RequestConfig<TBody>): Promise<TResponse> {
  const { method, url, params, data } = config;
  const httpCall = httpClient.request<TResponse>({ method, url, params, data });

  try {
    const response = await httpCall;
    return response.data;
  } catch (error) {
    if (import.meta.env.DEV) {
      const fallback = mockFallback(config);
      if (fallback !== undefined) {
        return fallback as TResponse;
      }
    }
    throw error;
  }
}

function mockFallback<TBody>(config: RequestConfig<TBody>): unknown {
  const { method, url, data } = config;

  if (method === 'post' && url === '/crm/contacts') {
    const payload = (data ?? {}) as Partial<Contact>;
    const id = payload.id ?? generateId('cust');
    return {
      id,
      firstName: payload.firstName ?? 'Nuovo',
      lastName: payload.lastName ?? 'Contatto',
      email: payload.email ?? '',
      ownerId: payload.ownerId ?? 'user-ivan',
      companyName: payload.companyName,
      phone: payload.phone,
      territory: payload.territory ?? 'FRANCESCO',
      region: payload.region,
      lifetimeValue: payload.lifetimeValue ?? 0,
      lastOrderDate: payload.lastOrderDate,
      tags: payload.tags ?? [],
    } satisfies Contact;
  }

  if (method === 'post' && url === '/crm/orders') {
    const payload = (data ?? {}) as Partial<Order>;
    const id = payload.id ?? generateId('ord');
    const orderDate = payload.orderDate ?? new Date().toISOString().slice(0, 10);
    const lines = Array.isArray(payload.lines)
      ? payload.lines.map((line, index) => ({
          id: line.id ?? generateId(`line-${index}`),
          orderId: id,
          product_uuid: line.product_uuid,
          quantity: line.quantity ?? 0,
          unitPrice: line.unitPrice ?? 0,
          product: line.product,
        }))
      : [];
    const totalValue = payload.totalValue ?? lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0);
    return {
      id,
      orderDate,
      status: payload.status ?? 'CREATED',
      totalValue,
      ownerId: payload.ownerId ?? 'user-ivan',
      contactId: payload.contactId ?? mockContacts[0]?.id ?? 'cust-001',
      lines,
      approvedById: payload.approvedById,
    } satisfies Order;
  }

  if (method === 'patch' && url.startsWith('/crm/leads/')) {
    const payload = (data ?? {}) as Partial<Lead>;
    const leadId = url.split('/').pop() ?? generateId('lead');
    const existing = mockLeads.find((lead) => lead.id === leadId);
    if (existing) {
      return {
        ...existing,
        ...payload,
        updatedAt: new Date().toISOString(),
      } satisfies Lead;
    }
    return {
      id: leadId,
      title: payload.title ?? 'Lead aggiornato',
      status: payload.status ?? 'NEW',
      ownerId: payload.ownerId ?? 'user-ivan',
      contactId: payload.contactId ?? mockContacts[0]?.id ?? 'cust-001',
      value: payload.value ?? 0,
      expectedCloseDate: payload.expectedCloseDate,
      createdAt: payload.createdAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      productInterests: payload.productInterests ?? [],
      probability: payload.probability ?? 0.1,
    } satisfies Lead;
  }

  switch (url) {
    case '/crm/contacts':
      return mockContacts;
    case '/crm/leads':
      return mockLeads;
    case '/crm/orders':
      return mockOrders;
    case '/crm/interactions':
      return mockInteractions;
    case '/crm/accounts/snapshots':
      return mockAccountSnapshots;
    case '/analytics/kpis':
      return mockKpis;
    case '/analytics/pipeline-metrics':
      return mockPipelineMetrics;
    case '/analytics/pivot':
      return mockPivotResult;
    case '/analytics/territory-performance':
      return mockTerritoryPerformance;
    case '/analytics/pipeline-summary':
      return mockPipelineSummary;
    default:
      return undefined;
  }
}

export interface GetLeadsParams {
  status?: string;
  ownerId?: string;
}

export interface GetKpisParams {
  scope?: ScopeKey;
  segment?: SegmentKey;
  metricKeys?: MetricKey[];
}

export interface GetPivotParams {
  query: PivotQuery;
}

export interface GetAccountSnapshotsParams {
  territory?: Territory;
}

export const Api = {
  getContacts: () => request<Contact[]>({ method: 'get', url: '/crm/contacts' }),
  getLeads: (params?: GetLeadsParams) =>
    request<Lead[]>({ method: 'get', url: '/crm/leads', params }),
  getOrders: () => request<Order[]>({ method: 'get', url: '/crm/orders' }),
  getInteractions: () =>
    request<Interaction[]>({ method: 'get', url: '/crm/interactions' }),
  getAccountSnapshots: (params?: GetAccountSnapshotsParams) =>
    request<AccountSnapshot[]>({
      method: 'get',
      url: '/crm/accounts/snapshots',
      params,
    }),
  getKpis: (params?: GetKpisParams) =>
    request<KpiValue[]>({ method: 'get', url: '/analytics/kpis', params }),
  getPipelineMetrics: () =>
    request<PipelineMetricSnapshot[]>({
      method: 'get',
      url: '/analytics/pipeline-metrics',
    }),
  getPivot: (params: GetPivotParams) =>
    request<PivotResult>({ method: 'post', url: '/analytics/pivot', data: params.query }),
  getTerritoryPerformance: () =>
    request<TerritoryPerformance[]>({
      method: 'get',
      url: '/analytics/territory-performance',
    }),
  getPipelineSummary: () =>
    request<PipelineSummary>({
      method: 'get',
      url: '/analytics/pipeline-summary',
    }),
  createContact: (payload: Partial<Contact>) =>
    request<Contact, Partial<Contact>>({
      method: 'post',
      url: '/crm/contacts',
      data: payload,
    }),
  updateLeadStatus: (leadId: string, status: LeadStatus) =>
    request<Lead, Partial<Lead>>({
      method: 'patch',
      url: `/crm/leads/${leadId}`,
      data: { status },
    }),
  createOrder: (payload: Partial<Order>) =>
    request<Order, Partial<Order>>({
      method: 'post',
      url: '/crm/orders',
      data: payload,
    }),
};

const mockContacts: Contact[] = [
  {
    id: 'cust-001',
    firstName: 'Luca',
    lastName: 'Milano',
    email: 'luca.milano@example.com',
    ownerId: 'user-ivan',
    companyName: 'Vape Store Milano',
    territory: 'FRANCESCO',
    region: 'Lombardia',
    lifetimeValue: 15750,
    lastOrderDate: '2025-09-15',
    tags: ['CAMPIONI'],
  },
  {
    id: 'cust-002',
    firstName: 'Giulia',
    lastName: 'Bianchi',
    email: 'giulia.bianchi@example.com',
    ownerId: 'user-john',
    companyName: 'Tabacchi Bianchi',
    territory: 'JOHN',
    region: 'Veneto',
    lifetimeValue: 8920,
    lastOrderDate: '2025-09-18',
    tags: ['CLIENTI FEDELI'],
  },
  {
    id: 'cust-003',
    firstName: 'Antonio',
    lastName: 'Rossi',
    email: 'antonio.rossi@example.com',
    ownerId: 'user-francesco',
    companyName: 'Smoke Shop Napoli',
    territory: 'FRANCESCO',
    region: 'Campania',
    lifetimeValue: 5240,
    lastOrderDate: '2025-08-12',
    tags: ['A RISCHIO'],
  },
  {
    id: 'cust-004',
    firstName: 'Sara',
    lastName: 'Torino',
    email: 'sara.torino@example.com',
    ownerId: 'user-francesco',
    companyName: 'Vaping Corner Torino',
    territory: 'FRANCESCO',
    region: 'Piemonte',
    lifetimeValue: 12400,
    lastOrderDate: '2025-09-20',
    tags: ['POTENZIALI FEDELI'],
  },
  {
    id: 'cust-005',
    firstName: 'Elena',
    lastName: 'Bologna',
    email: 'elena.bologna@example.com',
    ownerId: 'user-john',
    companyName: 'E-Smoke Bologna',
    territory: 'JOHN',
    region: 'Emilia-Romagna',
    lifetimeValue: 3200,
    lastOrderDate: '2025-09-22',
    tags: ['NUOVI CLIENTI'],
  },
];

const mockLeads: Lead[] = [
  {
    id: 'lead-001',
    title: 'Vape Store Milano - Premium Bundle',
    status: 'NEGOTIATION',
    ownerId: 'user-francesco',
    contactId: 'cust-001',
    value: 9800,
    expectedCloseDate: '2025-10-05',
    createdAt: '2025-08-30',
    updatedAt: '2025-09-21',
    productInterests: ['Liquidi Premium', 'Dispositivi Pro'],
    probability: 0.75,
  },
  {
    id: 'lead-002',
    title: 'Tabacchi Bianchi - Refill Mensile',
    status: 'PROPOSAL_SENT',
    ownerId: 'user-john',
    contactId: 'cust-002',
    value: 4200,
    expectedCloseDate: '2025-10-12',
    createdAt: '2025-09-01',
    updatedAt: '2025-09-18',
    productInterests: ['Refill Standard'],
    probability: 0.55,
  },
  {
    id: 'lead-003',
    title: 'Smoke Shop Napoli - Linea Starter',
    status: 'QUALIFIED',
    ownerId: 'user-francesco',
    contactId: 'cust-003',
    value: 3100,
    expectedCloseDate: '2025-10-20',
    createdAt: '2025-09-10',
    updatedAt: '2025-09-19',
    productInterests: ['Kit Starter'],
    probability: 0.35,
  },
  {
    id: 'lead-004',
    title: 'Vaping Corner Torino - Upsell Accessori',
    status: 'CONTACTED',
    ownerId: 'user-francesco',
    contactId: 'cust-004',
    value: 2500,
    expectedCloseDate: '2025-10-15',
    createdAt: '2025-09-14',
    updatedAt: '2025-09-19',
    productInterests: ['Accessori'],
    probability: 0.15,
  },
  {
    id: 'lead-005',
    title: 'E-Smoke Bologna - Contratto Annuale',
    status: 'NEW',
    ownerId: 'user-john',
    contactId: 'cust-005',
    value: 8200,
    expectedCloseDate: '2025-11-02',
    createdAt: '2025-09-21',
    updatedAt: '2025-09-21',
    productInterests: ['Contratto Loyalty'],
    probability: 0.05,
  },
  {
    id: 'lead-006',
    title: 'Outlet Fumo Roma - Retargeting',
    status: 'LOST',
    ownerId: 'user-ivan',
    contactId: 'cust-003',
    value: 1900,
    expectedCloseDate: '2025-09-10',
    createdAt: '2025-08-10',
    updatedAt: '2025-09-05',
    productInterests: ['Liquidi Base'],
    probability: 0,
  },
  {
    id: 'lead-007',
    title: 'Ingrosso Vape Firenze - Riordino',
    status: 'WON',
    ownerId: 'user-ivan',
    contactId: 'cust-004',
    value: 11200,
    expectedCloseDate: '2025-09-05',
    createdAt: '2025-07-28',
    updatedAt: '2025-09-05',
    productInterests: ['Linea Premium'],
    probability: 1,
  },
];

const mockOrders: Order[] = [
  {
    id: 'ord-001',
    orderDate: '2025-09-05',
    status: 'FULFILLED',
    totalValue: 11200,
    ownerId: 'user-ivan',
    contactId: 'cust-004',
    lines: [
      {
        id: 'ord-001-line-1',
        orderId: 'ord-001',
        product_uuid: 'prod-001',
        quantity: 20,
        unitPrice: 560,
      },
    ],
  },
  {
    id: 'ord-002',
    orderDate: '2025-09-18',
    status: 'APPROVED',
    totalValue: 8920,
    ownerId: 'user-john',
    contactId: 'cust-002',
    lines: [
      {
        id: 'ord-002-line-1',
        orderId: 'ord-002',
        product_uuid: 'prod-002',
        quantity: 80,
        unitPrice: 111.5,
      },
    ],
  },
];

const mockInteractions: Interaction[] = [
  {
    id: 'int-001',
    type: 'CALL',
    date: '2025-09-18T10:30:00Z',
    ownerId: 'user-francesco',
    contactId: 'cust-001',
    summary: 'Call di follow-up su proposta bundle premium',
    outcome: 'POSITIVE',
  },
  {
    id: 'int-002',
    type: 'VISIT',
    date: '2025-09-17T14:00:00Z',
    ownerId: 'user-john',
    contactId: 'cust-002',
    summary: 'Visita in store per demo nuovi dispositivi',
    outcome: 'NEUTRAL',
  },
  {
    id: 'int-003',
    type: 'EMAIL',
    date: '2025-09-16T08:45:00Z',
    ownerId: 'user-francesco',
    contactId: 'cust-003',
    leadId: 'lead-003',
    summary: 'Email con catalogo kit starter e condizioni commerciali',
    outcome: 'POSITIVE',
  },
];

const mockAccountSnapshots: AccountSnapshot[] = mockContacts.map((contact) => ({
  contact,
  lastOrder: mockOrders.find((order) => order.contactId === contact.id),
  openLeads: mockLeads.filter(
    (lead) =>
      lead.contactId === contact.id &&
      lead.status !== 'WON' &&
      lead.status !== 'LOST'
  ),
  recentInteractions: mockInteractions
    .filter((interaction) => interaction.contactId === contact.id)
    .slice(0, 5),
}));

const mockKpis: KpiValue[] = [
  {
    key: 'ricavi',
    label: 'Ricavi (Imponibile)',
    value: 412_580,
    unit: 'currency',
    decimals: 2,
    description: 'Ricavi generati dal periodo selezionato.',
    trend: 0.08,
    comparisonLabel: 'vs. 90gg prec.',
    scope: 'analitico_full',
  },
  {
    key: 'ordini',
    label: 'Numero Ordini',
    value: 1480,
    unit: 'count',
    description: 'Numero di documenti ordine emessi.',
    trend: 0.12,
    comparisonLabel: 'vs. 90gg prec.',
    scope: 'analitico_full',
  },
  {
    key: 'quantita_venduta',
    label: 'Quantità venduta',
    value: 93_420,
    unit: 'quantity',
    description: 'Pezzi totali venduti nel periodo.',
    trend: -0.03,
    comparisonLabel: 'vs. 90gg prec.',
    scope: 'analitico_full',
  },
  {
    key: 'aov',
    label: 'Average Order Value',
    value: 279,
    unit: 'currency',
    decimals: 2,
    description: 'Ticket medio per ordine.',
    trend: -0.01,
    comparisonLabel: 'vs. 90gg prec.',
    scope: 'analitico_full',
  },
];

const mockPipelineMetrics: PipelineMetricSnapshot[] = PIPELINE_STAGES.map((stage) => {
  const leads = mockLeads.filter((lead) => lead.status === stage.status);
  const totalValue = leads.reduce((sum, lead) => sum + (lead.value ?? 0), 0);
  return {
    stage: stage.status,
    leadCount: leads.length,
    totalValue,
    conversionRate: stage.probability,
  };
});

const mockPivotResult: PivotResult = {
  query: {
    dimensions: ['mese', 'categoria'],
    measures: ['ricavi', 'ordini', 'aov'],
  },
  rows: [
    {
      mese: '2025-07',
      categoria: 'Liquidi Premium',
      ricavi: 128_300,
      ordini: 410,
      aov: 313,
    },
    {
      mese: '2025-08',
      categoria: 'Dispositivi Pro',
      ricavi: 96_840,
      ordini: 320,
      aov: 302,
    },
    {
      mese: '2025-09',
      categoria: 'Accessori',
      ricavi: 74_210,
      ordini: 290,
      aov: 256,
    },
  ] satisfies PivotRow[],
};

const mockTerritoryPerformance: TerritoryPerformance[] = [
  {
    territory: 'FRANCESCO',
    ricavi: 182_200,
    ordini: 620,
    quantita_venduta: 41_200,
    topSegmentShare: 0.42,
  },
  {
    territory: 'JOHN',
    ricavi: 143_100,
    ordini: 520,
    quantita_venduta: 33_500,
    topSegmentShare: 0.38,
  },
  {
    territory: 'IVAN_ALL',
    ricavi: 87_280,
    ordini: 340,
    quantita_venduta: 18_720,
    topSegmentShare: 0.31,
  },
];

const mockPipelineSummary: PipelineSummary = {
  totalLeads: mockLeads.filter((lead) => lead.status !== 'WON' && lead.status !== 'LOST').length,
  weightedPipeline: mockLeads.reduce(
    (sum, lead) => sum + (lead.value ?? 0) * (lead.probability ?? 0),
    0
  ),
  forecastNext90Days: 186_500,
};

export type { PivotRow };
