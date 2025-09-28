import type { Contact, LeadStatus, OrderStatus, Territory } from '../types';

export interface ContactFilters {
  q?: string;
  region?: string;
  province?: string;
  tags?: string[];
  segment?: string;
  clusterClienti?: string;
  clusterProdotti?: string;
  ownerId?: string;
  territory?: Territory | 'ALL';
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
