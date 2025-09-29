import {
  mockContacts,
  mockKpis,
  mockLeads,
  mockOrders,
  mockPipelineMetrics,
  mockPipelineSummary,
  mockPivotResult,
  mockSnapshots,
  mockTerritoryPerformance,
} from './data';
import type {
  AccountSnapshot,
  Contact,
  Lead,
  LeadStatus,
  Order,
} from '../../types';
import type {
  AnalyticsFilterParams,
  ContactFilters,
  CreateLeadPayload,
  GetPivotParams,
  GetKpisParams,
  LeadPatchPayload,
  OrderCreatePayload,
  PaginatedContacts,
} from '../api-types';
import type { PivotResult } from '../../types';

const contactsStore: Contact[] = [...mockContacts];
const leadsStore: Lead[] = [...mockLeads];
const ordersStore: Order[] = [...mockOrders];
const snapshotsStore: AccountSnapshot[] = [...mockSnapshots];

const generateId = (prefix: string) => `${prefix}_${Math.random().toString(36).slice(2, 8)}`;

const normalizeContact = (contact: Contact): Contact => ({
  ...contact,
  company: contact.company ?? contact.companyName,
  companyName: contact.companyName ?? contact.company,
});

const matchesFilters = (contact: Contact, filters: ContactFilters): boolean => {
  const { q, region, province, tags, segment, clusterClienti, clusterProdotti, ownerId, territory } = filters;
  if (q) {
    const haystack = [contact.firstName, contact.lastName, contact.email, contact.company, contact.companyName]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    if (!haystack.includes(q.toLowerCase())) {
      return false;
    }
  }
  if (region && contact.region !== region) {
    return false;
  }
  if (province && contact.province !== province) {
    return false;
  }
  if (territory && territory !== 'ALL' && contact.territory !== territory) {
    return false;
  }
  if (ownerId && contact.ownerId !== ownerId) {
    return false;
  }
  if (segment && contact.rfm?.segment !== segment) {
    return false;
  }
  if (clusterClienti && contact.clusters?.clienti !== clusterClienti) {
    return false;
  }
  if (clusterProdotti && contact.clusters?.prodotti !== clusterProdotti) {
    return false;
  }
  if (tags?.length) {
    const target = new Set(contact.tags?.map((tag) => tag.toLowerCase()) ?? []);
    if (!tags.every((tag) => target.has(tag.toLowerCase()))) {
      return false;
    }
  }
  return true;
};

export const mockApi = {
  async getContacts(filters: ContactFilters = {}): Promise<PaginatedContacts> {
    const page = filters.page ?? 1;
    const pageSize = filters.pageSize ?? 25;
    const filtered = contactsStore.filter((contact) => matchesFilters(contact, filters)).map(normalizeContact);
    const start = (page - 1) * pageSize;
    return {
      items: filtered.slice(start, start + pageSize),
      total: filtered.length,
      page,
      pageSize,
    };
  },
  async createContact(payload: Partial<Contact>): Promise<Contact> {
    const contact: Contact = normalizeContact({
      id: generateId('ct'),
      firstName: payload.firstName ?? 'Nuovo',
      lastName: payload.lastName ?? 'Contatto',
      email: payload.email ?? 'n/a@example.com',
      ownerId: payload.ownerId ?? 'user-ivan',
      territory: payload.territory ?? 'FRANCESCO',
      region: payload.region,
      province: payload.province,
      tags: payload.tags ?? [],
      rfm: payload.rfm,
      clusters: payload.clusters,
      phone: payload.phone,
      company: payload.company ?? payload.companyName,
      lifetimeValue: 0,
      lastOrderDate: undefined,
    });
    contactsStore.unshift(contact);
    return contact;
  },
  async getLeads(params: { ownerId?: string; territory?: string; stage?: LeadStatus; q?: string } = {}): Promise<Lead[]> {
    return leadsStore.filter((lead) => {
      if (params.ownerId && lead.ownerId !== params.ownerId) {
        return false;
      }
      if (params.territory && lead.territory !== params.territory) {
        return false;
      }
      if (params.stage && lead.status !== params.stage) {
        return false;
      }
      if (params.q && !lead.title.toLowerCase().includes(params.q.toLowerCase())) {
        return false;
      }
      return true;
    });
  },
  async getLead(leadId: string): Promise<Lead> {
    const lead = leadsStore.find((item) => item.id === leadId);
    if (!lead) {
      throw new Error('Lead not found');
    }
    return lead;
  },
  async createLead(payload: CreateLeadPayload): Promise<Lead> {
    const contact = contactsStore.find((item) => item.id === payload.contactId);
    if (!contact) {
      throw new Error('Contatto non valido');
    }
    const now = new Date().toISOString();
    const lead: Lead = {
      id: generateId('ld'),
      title: payload.title,
      status: 'NEW',
      ownerId: payload.ownerId,
      contactId: payload.contactId,
      territory: contact.territory,
      value: payload.amount,
      valueSummary: { amount: payload.amount, currency: payload.currency ?? 'EUR' },
      probability: 0.05,
      notes: payload.notes,
      createdAt: now,
      updatedAt: now,
      timeline: [],
      reminder: { nextAt: null, snoozedUntil: null },
    };
    leadsStore.unshift(lead);
    return lead;
  },
  async updateLead(leadId: string, patch: LeadPatchPayload): Promise<Lead> {
    const index = leadsStore.findIndex((item) => item.id === leadId);
    if (index === -1) {
      throw new Error('Lead non trovato');
    }
    const current = leadsStore[index];
    const updated: Lead = {
      ...current,
      ...patch,
      status: patch.stage ?? patch.status ?? current.status,
      value: patch.value ?? patch.amount ?? current.value,
      probability: patch.probability ?? current.probability,
      notes: patch.notes ?? current.notes,
      timeline: patch.timeline ?? current.timeline ?? [],
      reminder: patch.reminder ?? current.reminder ?? { nextAt: null, snoozedUntil: null },
      updatedAt: new Date().toISOString(),
    };
    leadsStore[index] = updated;
    return updated;
  },
  async updateLeadStage(leadId: string, stage: LeadStatus): Promise<Lead> {
    return this.updateLead(leadId, { stage });
  },
  async getOrders(): Promise<Order[]> {
    return [...ordersStore];
  },
  async createOrder(payload: OrderCreatePayload): Promise<Order> {
    const now = new Date().toISOString();
    const totalValue = payload.lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0);
    const order: Order = {
      id: generateId('ord'),
      contactId: payload.contactId,
      ownerId: payload.ownerId,
      territory: payload.territory,
      orderDate: payload.orderDate ?? now.slice(0, 10),
      status: payload.status,
      lines: payload.lines.map((line) => ({
        id: line.id,
        orderId: '',
        product_uuid: line.sku,
        quantity: line.quantity,
        unitPrice: line.unitPrice,
        product: line.name ? { product_uuid: line.sku, nome_prodotto: line.name, categoria: 'N/A' } : undefined,
      })),
      totalValue,
      history: [
        { at: now, status: payload.status },
      ],
    };
    ordersStore.unshift(order);
    return order;
  },
  async getAccountSnapshots(params: AnalyticsFilterParams = {}): Promise<AccountSnapshot[]> {
    const { territory, ownerId } = params;
    return snapshotsStore.filter((snapshot) => {
      if (territory && territory !== 'ALL' && snapshot.contact.territory !== territory) {
        return false;
      }
      if (ownerId && snapshot.contact.ownerId !== ownerId) {
        return false;
      }
      return true;
    });
  },
  async getKpis(params: GetKpisParams = {}) {
    let items = [...mockKpis];
    if (params.scope) {
      items = items.filter((item) => item.scope === params.scope);
    }
    if (params.metricKeys?.length) {
      const keys = new Set(params.metricKeys);
      items = items.filter((item) => keys.has(item.key) || keys.has(item.code));
    }
    return items;
  },
  async getPipelineMetrics(_params: AnalyticsFilterParams = {}) {
    return mockPipelineMetrics;
  },
  async getPipelineSummary(_params: AnalyticsFilterParams = {}) {
    return mockPipelineSummary;
  },
  async getTerritoryPerformance(params: AnalyticsFilterParams = {}) {
    const { territory } = params;
    if (!territory || territory === 'ALL') {
      return mockTerritoryPerformance;
    }
    return mockTerritoryPerformance.filter((row) => row.territory === territory);
  },
  async getTopCustomers(params: AnalyticsFilterParams = {}) {
    const rows = [
      { customerId: 'ct_002', customerName: 'Smoke Hub Napoli', territory: 'FRANCESCO', revenue: 24500.5 },
      { customerId: 'ct_004', customerName: 'Premium Vape Milano', territory: 'IVAN_CEO', revenue: 19800 },
      { customerId: 'ct_001', customerName: 'Tabaccheria Rossi', territory: 'JOHN', revenue: 12400 },
    ];
    if (!params.territory || params.territory === 'ALL') {
      return rows;
    }
    return rows.filter((row) => row.territory === params.territory);
  },
  async getTopProducts(_params: AnalyticsFilterParams = {}) {
    const rows = [
      { sku: 'VG120-250-RTM', name: 'VG 120 (250) RTM', revenue: 18210, orders: 54 },
      { sku: 'KIT-PRO-01', name: 'Kit Pro', revenue: 15400, orders: 38 },
      { sku: 'LQD-CLASSIC-12', name: 'Liquido Classic 12mg', revenue: 9600, orders: 61 },
    ];
    return rows;
  },
  async getMix(params: AnalyticsFilterParams = {}) {
    const rows = [
      { category: 'Liquidi', territory: 'FRANCESCO', share: 0.42 },
      { category: 'Dispositivi', territory: 'FRANCESCO', share: 0.33 },
      { category: 'Accessori', territory: 'FRANCESCO', share: 0.25 },
      { category: 'Liquidi', territory: 'JOHN', share: 0.48 },
      { category: 'Dispositivi', territory: 'JOHN', share: 0.31 },
      { category: 'Accessori', territory: 'JOHN', share: 0.21 },
    ];
    if (!params.territory || params.territory === 'ALL') {
      return rows;
    }
    return rows.filter((row) => row.territory === params.territory);
  },
  async getTrend(_params: AnalyticsFilterParams = {}) {
    return [
      { date: '2025-05-01', revenue: 28000 },
      { date: '2025-06-01', revenue: 32000 },
      { date: '2025-07-01', revenue: 35000 },
      { date: '2025-08-01', revenue: 37500 },
      { date: '2025-09-01', revenue: 40210.5 },
    ];
  },
  async getSeasonality(_params: AnalyticsFilterParams = {}) {
    return [
      { month: '2025-01', current: 21000, previous: 19000 },
      { month: '2025-02', current: 19800, previous: 20000 },
      { month: '2025-03', current: 24000, previous: 21500 },
      { month: '2025-04', current: 26000, previous: 22500 },
      { month: '2025-05', current: 28000, previous: 23500 },
      { month: '2025-06', current: 32000, previous: 24000 },
    ];
  },
  async getCohort(_params: AnalyticsFilterParams = {}) {
    return [
      { cohort: '2025-W20', weeks: [0.6, 0.48, 0.41, 0.33] },
      { cohort: '2025-W21', weeks: [0.58, 0.46, 0.39, 0.32] },
      { cohort: '2025-W22', weeks: [0.62, 0.5, 0.43, 0.35] },
    ];
  },
  async getPivot(params: GetPivotParams): Promise<PivotResult> {
    return {
      ...mockPivotResult,
      query: params.query,
    };
  },
};
