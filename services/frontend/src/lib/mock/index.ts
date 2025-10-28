import {
  mockContacts,
  mockKpis,
  mockLeads,
  mockOrders,
  mockTrendPoints,
  mockSeasonality,
  mockCategoryPerformance,
  mockRfmMix,
  mockCohortWeekly,
  mockCohortMonthly,
  mockJournalEntries,
  mockPipelineMetrics,
  mockPipelineSummary,
  mockPullPipelineItems,
  mockPivotResult,
  mockSnapshots,
  mockTerritoryPerformance,
  mockRecommendations,
} from './data';
import { MOVE_REASON_MAP, PIPELINE_RULES } from '../../domain/pipeline/rules';
import { isSuccessOnly } from '../../domain/pipeline/archive';
import type {
  AccountSnapshot,
  CategoryMixRow,
  CategoryPerformanceEntry,
  CohortRetentionRow,
  Contact,
  ContactPipelineState,
  ClientType,
  Lead,
  LeadStatus,
  Order,
  PipelineType,
  JournalEntry,
  PullPipelineItem,
  PullPipelineMetricsSnapshot,
  PullPipelineStatus,
  PullPipelineSummary,
  PipelineSummary,
  PipelineMetricSnapshot,
  RfmMixSegment,
  SeasonalityEntry,
  TrendPoint,
  Recommendation,
} from '../../types';
import type {
  AnalyticsFilterParams,
  ContactFilters,
  CreateLeadPayload,
  PostJournalEventPayload,
  GetPivotParams,
  GetKpisParams,
  LeadPatchPayload,
  PromoteLeadPayload,
  CreateContactMembershipPayload,
  OrderCreatePayload,
  UpdatePullPipelineStagePayload,
  PaginatedContacts,
  GetJournalParams,
  GetRecommendationsParams,
  PromotionRequest,
  PromotionResponse,
  ArchiveRequest,
  ArchiveResponse,
  PermissionFlags,
  ContactMembershipResponse,
  CreateMembershipResponse,
  MembershipInfo,
  ContactStatusHistoryEntry,
} from '../api-types';
import type { PivotResult } from '../../types';

const contactsStore: Contact[] = [...mockContacts];
const leadsStore: Lead[] = [...mockLeads];
const ordersStore: Order[] = [...mockOrders];
const snapshotsStore: AccountSnapshot[] = [...mockSnapshots];
const pullPipelineStore: PullPipelineItem[] = [...mockPullPipelineItems];
const journalStore: JournalEntry[] = [...mockJournalEntries];

type TransitionPayload = {
  contactId: string;
  pipeline: PipelineType;
  target: string;
  reason?: string | null;
  note?: string | null;
  clientType?: string | null;
};

type MembershipExtras = { clientType?: ClientType };

const ARCHIVE_ENABLED_ROLES = new Set(['BACKOFFICE', 'CEO', 'OWNER']);
let activeMockUserRole: string | null = null;

export const setMockUserRole = (role: string | null | undefined) => {
  activeMockUserRole = role ? role.toUpperCase() : null;
};

const PUSH_STAGE_ORDER: LeadStatus[] = ['NUOVI', 'QUALIFICATI', 'PROPOSTA', 'NEGOZIAZIONE', 'ATTIVO', 'PERSO'];

const PUSH_STAGE_PROBABILITY: Record<LeadStatus, number> = {
  NUOVI: 0.05,
  QUALIFICATI: 0.2,
  PROPOSTA: 0.45,
  NEGOZIAZIONE: 0.65,
  ATTIVO: 1,
  PERSO: 0,
};

const computePushSummary = (): PipelineSummary => {
  const stageCounts = PUSH_STAGE_ORDER.reduce<Record<LeadStatus, number>>((acc, status) => {
    acc[status] = 0;
    return acc;
  }, {} as Record<LeadStatus, number>);
  let weightedPipeline = 0;
  let forecast = 0;

  leadsStore.forEach((lead) => {
    const status = lead.status;
    stageCounts[status] = (stageCounts[status] ?? 0) + 1;
    const value = lead.value ?? lead.valueSummary?.amount ?? 0;
    const probability = PUSH_STAGE_PROBABILITY[status] ?? 0;
    weightedPipeline += value * probability;
    if (status === 'NEGOZIAZIONE' || status === 'ATTIVO') {
      forecast += value;
    }
  });

  return {
    totalLeads: leadsStore.length,
    weightedPipeline: Math.round(weightedPipeline),
    forecastNext90Days: Math.round(forecast),
    stageCounts,
  };
};

const computePushMetrics = (): PipelineMetricSnapshot[] => {
  const conversionBaseline: Record<LeadStatus, number> = {
    NUOVI: 0.62,
    QUALIFICATI: 0.55,
    PROPOSTA: 0.5,
    NEGOZIAZIONE: 0.48,
    ATTIVO: 1,
    PERSO: 0,
  };

  return PUSH_STAGE_ORDER.map((status) => {
    const leads = leadsStore.filter((lead) => lead.status === status);
    const totalValue = leads.reduce((sum, lead) => sum + (lead.value ?? lead.valueSummary?.amount ?? 0), 0);
    return {
      stage: status,
      leadCount: leads.length,
      totalValue,
      conversionRate: conversionBaseline[status] ?? 0,
    } satisfies PipelineMetricSnapshot;
  });
};

const computePullSummary = (): PullPipelineSummary => {
  const stageCounts = pullPipelineStore.reduce<Record<PullPipelineStatus, number>>(
    (acc, item) => ({
      ...acc,
      [item.status]: (acc[item.status] ?? 0) + 1,
    }),
    {
      NUOVO_ORDINE: 0,
      IN_LAVORAZIONE: 0,
      EVASO: 0,
      NON_EVASO: 0,
    },
  );

  const totalClients = pullPipelineStore.length;
  const fulfilled = stageCounts.EVASO;
  const openOrders = totalClients - fulfilled;

  return {
    totalClients,
    fulfilledRatio: totalClients === 0 ? 0 : fulfilled / totalClients,
    openOrders,
    stageCounts,
  };
};

const computePullMetrics = (): PullPipelineMetricsSnapshot[] => {
  return Object.entries(
    pullPipelineStore.reduce<Record<PullPipelineStatus, { count: number; value: number }>>(
      (acc, item) => {
        const value = item.expectedValue ?? 0;
        const current = acc[item.status] ?? { count: 0, value: 0 };
        acc[item.status] = { count: current.count + 1, value: current.value + value };
        return acc;
      },
      {
        NUOVO_ORDINE: { count: 0, value: 0 },
        IN_LAVORAZIONE: { count: 0, value: 0 },
        EVASO: { count: 0, value: 0 },
        NON_EVASO: { count: 0, value: 0 },
      },
    ),
  ).map(([status, aggregate]) => ({
    status: status as PullPipelineStatus,
    clientCount: aggregate.count,
    totalValue: aggregate.value,
  }));
};

const generateId = (prefix: string) => `${prefix}_${Math.random().toString(36).slice(2, 8)}`;

const createHistoryEntry = ({
  contactId,
  pipeline,
  stage,
  note,
  fromStatus,
  toStatus,
}: {
  contactId: string;
  pipeline: 'PUSH' | 'PULL';
  stage: string;
  note?: string;
  fromStatus?: string | null;
  toStatus?: string | null;
}): ContactStatusHistoryEntry => ({
  id: generateId('hst'),
  contactId,
  pipelineType: pipeline,
  stage,
  fromStatus: fromStatus ?? null,
  toStatus: toStatus ?? null,
  note: note ?? null,
  changedByUserId: 'user-mock',
  createdAt: new Date().toISOString(),
});

const buildMembership = ({
  contactId: _contactId,
  pipeline,
  stage,
  isActive,
  activatedAt,
  extras,
}: {
  contactId: string;
  pipeline: 'PUSH' | 'PULL';
  stage: string;
  isActive: boolean;
  activatedAt?: string;
  extras?: MembershipExtras;
}): MembershipInfo & { extras?: MembershipExtras } => {
  const membership: MembershipInfo & { extras?: MembershipExtras } = {
    pipeline,
    stage,
    isActive,
    activatedAt: activatedAt ?? new Date().toISOString(),
    deactivatedAt: isActive ? null : new Date().toISOString(),
  };

  if (extras) {
    membership.extras = { ...(membership.extras ?? {}), ...extras };
  }

  return membership;
};

const DEFAULT_MEMBERSHIP_STAGE: Record<PipelineType, string> = {
  PUSH: 'NUOVI',
  PULL: 'NUOVO_ORDINE',
};

const findExistingMembership = (
  contactId: string,
  pipeline: PipelineType,
): (MembershipInfo & { extras?: MembershipExtras }) | null => {
  const contact = contactsStore.find((item) => item.id === contactId);
  const storedClientType = resolveStoredClientType(contact);

  if (pipeline === 'PUSH') {
    const lead = leadsStore.find((item) => item.contactId === contactId);
    if (lead) {
      return buildMembership({
        contactId,
        pipeline: 'PUSH',
        stage: lead.status,
        isActive: lead.status !== 'PERSO',
        activatedAt: lead.createdAt,
        extras:
          lead.clientType || storedClientType
            ? { clientType: (lead.clientType ?? storedClientType) as ClientType }
            : undefined,
      });
    }
  }

  if (pipeline === 'PULL') {
    const pullItem = pullPipelineStore.find((item) => item.contactId === contactId);
    if (pullItem) {
      return buildMembership({
        contactId,
        pipeline: 'PULL',
        stage: pullItem.status,
        isActive: true,
        activatedAt: pullItem.createdAt,
        extras: storedClientType ? { clientType: storedClientType } : undefined,
      });
    }
  }

  return null;
};

const removePullPipelineMembership = (contactId: string) => {
  const initialLength = pullPipelineStore.length;
  if (!initialLength) {
    return;
  }
  const filtered = pullPipelineStore.filter((item) => item.contactId !== contactId);
  if (filtered.length !== initialLength) {
    pullPipelineStore.splice(0, pullPipelineStore.length, ...filtered);
  }
};

const throwMembershipConflict = (pipeline: PipelineType) => {
  const error = new Error(`Contatto già presente nella pipeline ${pipeline}`);
  const axiosLikeError = error as Error & {
    status?: number;
    response?: { status: number; data: { code: string; detail?: string } };
    isAxiosError?: boolean;
  };
  axiosLikeError.status = 409;
  axiosLikeError.response = {
    status: 409,
    data: { code: 'ALREADY_IN_PIPELINE', detail: 'Membership conflict' },
  };
  axiosLikeError.isAxiosError = true;
  throw error;
};

const throwTransitionNotAllowed = (fromStage: string, toStage: string, pipeline: PipelineType) => {
  const detail = `Transizione ${pipeline} ${fromStage} → ${toStage} non consentita`;
  const error = new Error(detail);
  const axiosLikeError = error as Error & {
    status?: number;
    response?: { status: number; data: { detail: string } };
    isAxiosError?: boolean;
  };
  axiosLikeError.status = 409;
  axiosLikeError.response = { status: 409, data: { detail } };
  axiosLikeError.isAxiosError = true;
  throw error;
};

const normalizeContact = (contact: Contact): Contact => {
  const namePart = `${contact.firstName ?? ''} ${contact.lastName ?? ''}`.trim();
  const derivedFullName = namePart !== '' ? namePart : undefined;
  const fullName = contact.fullName ?? derivedFullName ?? contact.email ?? contact.id;
  return {
    ...contact,
    company: contact.company ?? contact.companyName,
    companyName: contact.companyName ?? contact.company,
    fullName,
    tags: contact.tags ?? [],
    lastOrderDate: contact.lastOrderDate ?? undefined,
    lifetimeValue: contact.lifetimeValue ?? 0,
  };
};

const updateContactPipelineStates = (
  contact: Contact,
  pipeline: PipelineType,
  stage: string,
  extras?: { clientType?: ClientType },
): ContactPipelineState[] => {
  const existingStates = contact.pipelineStates ?? [];
  const now = new Date().toISOString();
  const index = existingStates.findIndex((state) => state.pipeline === pipeline);
  const base: ContactPipelineState =
    index !== -1
      ? { ...existingStates[index] }
      : { pipeline, stage, isActive: pipeline === 'PULL' ? true : stage !== 'PERSO', activatedAt: now, updatedAt: now };

  base.stage = stage;
  base.isActive = pipeline === 'PULL' ? true : stage !== 'PERSO';
  base.updatedAt = now;
  if (extras) {
    base.extras = { ...(base.extras ?? {}), ...extras };
  }

  const nextStates = [...existingStates];
  if (index !== -1) {
    nextStates[index] = base;
  } else {
    nextStates.push(base);
  }
  return nextStates;
};

const resolveStoredClientType = (contact: Contact | undefined): ClientType | undefined => {
  if (!contact) {
    return undefined;
  }
  const pipelineState = contact.pipelineStates?.find((state) => state.pipeline === 'PUSH');
  return pipelineState?.extras?.clientType ?? contact.clientType;
};

const USER_NAMES: Record<string, string> = {
  'user-francesco': 'Francesco Butera',
  'user-john': 'John Sforza',
  'user-ivan': 'Ivan Cernetti',
  'user-alex': 'Alexis Salgado',
};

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
  // ANCHOR: MOCK_PIPELINE_RULES_BEGIN
  async getPipelineRules(): Promise<{
    allowedTransitions: typeof PIPELINE_RULES;
    advanceReasons: Record<string, string[]>;
    archiveReasons: Record<string, string[]>;
    clientTypes: string[];
  }> {
    return {
      allowedTransitions: PIPELINE_RULES,
      advanceReasons: {
        NUOVI_LEAD: [...MOVE_REASON_MAP.NUOVI_LEAD],
      },
      archiveReasons: {},
      clientTypes: ['NEGOZIANTE', 'HORECA', 'ALTRO'],
    };
  },
  // ANCHOR: MOCK_PIPELINE_RULES_END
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
  async getContact(contactId: string): Promise<Contact> {
    const contact = contactsStore.find((item) => item.id === contactId);
    if (!contact) {
      const error = new Error('Contatto non trovato');
      const axiosLikeError = error as Error & {
        status?: number;
        response?: { status: number; data: { code: string; detail: string } };
        isAxiosError?: boolean;
      };
      axiosLikeError.status = 404;
      axiosLikeError.response = { status: 404, data: { code: 'CONTACT_NOT_FOUND', detail: 'Contatto non trovato' } };
      axiosLikeError.isAxiosError = true;
      throw error;
    }
    return normalizeContact({ ...contact });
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
      isActive: payload.isActive ?? false,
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
      status: 'NUOVI',
      stage: 'NUOVI',
      ownerId: payload.ownerId,
      ownerName: USER_NAMES[payload.ownerId] ?? payload.ownerId,
      contactId: payload.contactId,
      clientType: contact.clientType,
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
    const contactIndex = contactsStore.findIndex((item) => item.id === payload.contactId);
    if (contactIndex !== -1) {
      const pipelineStates = updateContactPipelineStates(contact, 'PUSH', 'NUOVI');
      contactsStore[contactIndex] = normalizeContact({ ...contact, pipelineStates });
    }
    return lead;
  },
  async updateLead(leadId: string, patch: LeadPatchPayload): Promise<Lead> {
    const index = leadsStore.findIndex((item) => item.id === leadId);
    if (index === -1) {
      throw new Error('Lead non trovato');
    }
    const current = leadsStore[index];
    const resolvedOwnerId = current.ownerId;
    const updated: Lead = {
      ...current,
      ...patch,
      ownerId: resolvedOwnerId,
      ownerName: current.ownerName ?? USER_NAMES[resolvedOwnerId] ?? resolvedOwnerId,
      status: patch.stage ?? patch.status ?? current.status,
      stage: patch.stage ?? patch.status ?? current.stage ?? current.status,
      value: patch.value ?? patch.amount ?? current.value,
      probability: patch.probability ?? current.probability,
      notes: patch.notes ?? current.notes,
      timeline: patch.timeline ?? current.timeline ?? [],
      reminder: patch.reminder ?? current.reminder ?? { nextAt: null, snoozedUntil: null },
      updatedAt: new Date().toISOString(),
    };
    leadsStore[index] = updated;
    const contactIndex = contactsStore.findIndex((contact) => contact.id === updated.contactId);
    if (contactIndex !== -1) {
      const contact = contactsStore[contactIndex];
      const tags = new Set(contact.tags ?? []);
      if (updated.status === 'ATTIVO') {
        tags.add('CLIENTE_ATTIVO');
      } else if (updated.status === 'PERSO') {
        tags.delete('CLIENTE_ATTIVO');
      }
      const resolvedClientType = updated.clientType ?? resolveStoredClientType(contact);
      const pipelineStates = updateContactPipelineStates(
        contact,
        'PUSH',
        updated.status,
        resolvedClientType ? { clientType: resolvedClientType } : undefined,
      );
      const nextContact = normalizeContact({
        ...contact,
        clientType: resolvedClientType ?? contact.clientType,
        pipelineStates,
        tags: Array.from(tags),
        isActive:
          updated.status === 'ATTIVO'
            ? true
            : updated.status === 'PERSO'
              ? false
              : contact.isActive,
      });
      contactsStore[contactIndex] = nextContact;
    }
    return updated;
  },
  async updateLeadStage(leadId: string, stage: LeadStatus): Promise<Lead> {
    return this.updateLead(leadId, { stage });
  },
  async getPullPipelineItems(params?: { status?: PullPipelineItem['status'] }): Promise<PullPipelineItem[]> {
    const items = [...pullPipelineStore];
    if (!params?.status) {
      return items;
    }
    return items.filter((item) => item.status === params.status);
  },
  async updatePullPipelineStage({ itemId, status }: UpdatePullPipelineStagePayload): Promise<PullPipelineItem> {
    const index = pullPipelineStore.findIndex((item) => item.id === itemId);
    if (index === -1) {
      throw new Error('Pipeline item non trovato');
    }
    const current = pullPipelineStore[index];
    const updated: PullPipelineItem = {
      ...current,
      status,
      updatedAt: new Date().toISOString(),
    };
    pullPipelineStore[index] = updated;
    return updated;
  },
  async transitionPipelineStage({
    contactId,
    pipeline,
    target,
    reason,
    note,
    clientType,
  }: TransitionPayload): Promise<{ ok: boolean }> {
    const otherPipeline: PipelineType = pipeline === 'PUSH' ? 'PULL' : 'PUSH';
    const otherMembership = findExistingMembership(contactId, otherPipeline);
    if (otherMembership && otherMembership.isActive) {
      throwMembershipConflict(otherMembership.pipeline);
    }

    const rules = PIPELINE_RULES[pipeline];
    if (!rules) {
      throw new Error(`Pipeline ${pipeline} non supportata`);
    }

    const now = new Date().toISOString();

    if (pipeline === 'PUSH') {
      const leadIndex = leadsStore.findIndex((item) => item.contactId === contactId);
      if (leadIndex === -1) {
        throw new Error('Lead non trovato nella pipeline PUSH');
      }
      const lead = leadsStore[leadIndex];
      const allowed = rules[lead.status] ?? [];
      if (!allowed.includes(target)) {
        throwTransitionNotAllowed(lead.status, target, pipeline);
      }

      const previousStage = lead.status;
      const contactIndex = contactsStore.findIndex((item) => item.id === contactId);
      const contact = contactIndex !== -1 ? contactsStore[contactIndex] : undefined;
      const normalizedClientType = clientType ?? undefined;
      let nextClientType: ClientType | undefined = lead.clientType;
      if (target === 'QUALIFICATI') {
        nextClientType =
          (normalizedClientType as ClientType | undefined) ??
          lead.clientType ??
          resolveStoredClientType(contact);
        if (!nextClientType) {
          const error = new Error('Tipo cliente obbligatorio per avanzare');
          const axiosLikeError = error as Error & {
            status?: number;
            response?: { status: number; data: { detail: string } };
            isAxiosError?: boolean;
          };
          axiosLikeError.status = 422;
          axiosLikeError.response = { status: 422, data: { detail: 'Tipo cliente obbligatorio per avanzare' } };
          axiosLikeError.isAxiosError = true;
          throw error;
        }
      }

      const updated: Lead = {
        ...lead,
        status: target as LeadStatus,
        stage: target as LeadStatus,
        updatedAt: now,
        clientType: nextClientType ?? lead.clientType,
      };
      leadsStore[leadIndex] = updated;

      if (contactIndex !== -1) {
        const contact = contactsStore[contactIndex];
        const tags = new Set(contact.tags ?? []);
        if (target === 'ATTIVO') {
          tags.add('CLIENTE_ATTIVO');
        } else if (target === 'PERSO') {
          tags.delete('CLIENTE_ATTIVO');
        }
        const pipelineStates = updateContactPipelineStates(
          contact,
          'PUSH',
          target,
          nextClientType ? { clientType: nextClientType } : undefined,
        );
        contactsStore[contactIndex] = normalizeContact({
          ...contact,
          clientType: nextClientType ?? contact.clientType,
          pipelineStates,
          tags: Array.from(tags),
          isActive:
            target === 'ATTIVO'
              ? true
              : target === 'PERSO'
                ? false
                : contact.isActive,
        });
      }

      const eventType =
        previousStage === 'PERSO' && target === 'QUALIFICATI' ? 'lead_recycle' : 'stage_transition';
      const transitionPayload: Record<string, unknown> = {};
      if (reason) {
        transitionPayload.reason = reason;
      }
      if (nextClientType && target === 'QUALIFICATI') {
        transitionPayload.clientType = nextClientType;
      }
      await this.postJournalEvent({
        contact_id: contactId,
        pipeline_type: 'PUSH',
        type: eventType,
        from_stage: previousStage,
        to_stage: target,
        performed_by: 'mock-user',
        performed_at: now,
        note: note ?? undefined,
        payload: Object.keys(transitionPayload).length ? transitionPayload : undefined,
      });

      return { ok: true };
    }

    const itemIndex = pullPipelineStore.findIndex((item) => item.contactId === contactId);
    if (itemIndex === -1) {
      throw new Error('Cliente non trovato nella pipeline PULL');
    }
    const item = pullPipelineStore[itemIndex];
    const allowed = rules[item.status] ?? [];
    if (!allowed.includes(target)) {
      throwTransitionNotAllowed(item.status, target, pipeline);
    }

    const updated: PullPipelineItem = {
      ...item,
      status: target as PullPipelineStatus,
      updatedAt: now,
    };
    pullPipelineStore[itemIndex] = updated;

    const eventType =
      item.status === 'NON_EVASO' && target === 'IN_LAVORAZIONE' ? 'order_reopen' : 'stage_transition';
    await this.postJournalEvent({
      contact_id: contactId,
      pipeline_type: 'PULL',
      type: eventType,
      from_stage: item.status,
      to_stage: target,
      performed_by: 'mock-user',
      performed_at: now,
    });

    return { ok: true };
  },
  async createContactMembership(
    contactId: string,
    payload: CreateContactMembershipPayload,
  ): Promise<CreateMembershipResponse> {
    const contact = contactsStore.find((item) => item.id === contactId);
    if (!contact) {
      throw new Error('Contatto non trovato');
    }
    const namePart = `${contact.firstName ?? ''} ${contact.lastName ?? ''}`.trim();
    const fullName =
      contact.fullName ?? (namePart !== '' ? namePart : undefined) ?? contact.email ?? `Lead ${contactId}`;
    const pipeline = payload.pipeline;
    const existingMembership = findExistingMembership(contactId, pipeline);
    if (existingMembership?.isActive) {
      throwMembershipConflict(existingMembership.pipeline);
    }
    const targetStage = payload.stage ?? DEFAULT_MEMBERSHIP_STAGE[pipeline];
    const now = new Date().toISOString();
    const note = payload.note ?? null;
    const storedClientType = resolveStoredClientType(contact);

    let membership: MembershipInfo | null = null;
    let lead: Lead | undefined;
    let pullItem: PullPipelineItem | undefined;
    let effectiveStage = targetStage;

    if (pipeline === 'PUSH') {
      const ownerId = contact.ownerId ?? 'user-john';
      const territory = contact.territory;
      const companyLabel = contact.companyName ?? contact.company;
      const normalizedCompany = companyLabel?.trim() ? companyLabel : undefined;
      const title = normalizedCompany ?? fullName;
      const amount = contact.lifetimeValue ?? 0;
      let existingLead = leadsStore.find((item) => item.contactId === contactId);
      if (existingLead) {
        existingLead.notes = note ?? existingLead.notes;
        existingLead = await this.updateLeadStage(existingLead.id, targetStage as LeadStatus);
        lead = existingLead;
      } else {
        lead = await this.createLead({
          contactId,
          ownerId,
          territory,
          title,
          amount,
          notes: note ?? 'Lead creato dalla rubrica contatti.',
        });
        if (targetStage !== 'NUOVI') {
          lead = await this.updateLeadStage(lead.id, targetStage as LeadStatus);
        }
      }
      if (lead) {
        lead.notes = note ?? lead.notes;
        effectiveStage = lead.status;
        membership = buildMembership({
          contactId,
          pipeline: 'PUSH',
          stage: lead.status,
          isActive: lead.status !== 'PERSO',
          activatedAt: lead.createdAt,
          extras:
            (lead.clientType ?? storedClientType)
              ? { clientType: (lead.clientType ?? storedClientType) as ClientType }
              : undefined,
        });
      }
    } else {
      const status = targetStage as PullPipelineStatus;
      removePullPipelineMembership(contactId);
      const item: PullPipelineItem = {
        id: generateId('pl'),
        contactId,
        contactName: fullName,
        ownerId: contact.ownerId,
        ownerName: USER_NAMES[contact.ownerId] ?? contact.ownerId,
        territory: contact.territory,
        status,
        expectedValue: contact.lifetimeValue ?? 0,
        lastOrderDate: contact.lastOrderDate,
        notes: note ?? 'Inserito dalla rubrica contatti.',
        createdAt: now,
        updatedAt: now,
      };
      pullPipelineStore.unshift(item);
      pullItem = item;
      effectiveStage = item.status;
      membership = buildMembership({
        contactId,
        pipeline: 'PULL',
        stage: item.status,
        isActive: true,
        activatedAt: now,
        extras:
          (storedClientType ?? contact.clientType)
            ? { clientType: (storedClientType ?? contact.clientType) as ClientType }
            : undefined,
      });
      const contactIndex = contactsStore.findIndex((candidate) => candidate.id === contactId);
      if (contactIndex !== -1) {
        const existing = contactsStore[contactIndex];
        const tags = new Set(existing.tags ?? []);
        tags.add('CLIENTE_ATTIVO');
        contactsStore[contactIndex] = normalizeContact({
          ...existing,
          isActive: true,
          tags: Array.from(tags),
        });
      }
    }

    const journalEntry = await this.postJournalEvent({
      contact_id: contactId,
      pipeline_type: pipeline,
      type: 'stage_transition',
      from_stage: existingMembership?.stage ?? null,
      to_stage: effectiveStage,
      performed_at: now,
      note: note ?? undefined,
      payload: { createdVia: 'contacts' },
    });

    return {
      exists: true,
      pipeline,
      stage: effectiveStage,
      updatedAt: now,
      idempotencyKey: generateId('idem'),
      lead,
      pullItem,
      membership: membership ?? undefined,
      journalEntry,
    } satisfies CreateMembershipResponse;
  },
  async promoteLead(payload: PromoteLeadPayload) {
    const lead = await this.updateLeadStage(payload.leadId, 'ATTIVO');
    const contact = contactsStore.find((item) => item.id === lead.contactId);
    const now = new Date().toISOString();
    const pullItem: PullPipelineItem = {
      id: generateId('pl'),
      contactId: lead.contactId,
      contactName: contact ? `${contact.firstName} ${contact.lastName}`.trim() : undefined,
      ownerId: lead.ownerId,
      ownerName: USER_NAMES[lead.ownerId] ?? lead.ownerId,
      territory: lead.territory,
      status: payload.targetStatus ?? 'NUOVO_ORDINE',
      expectedValue: lead.value ?? lead.valueSummary?.amount ?? 0,
      lastOrderDate: contact?.lastOrderDate,
      notes: 'Promosso dalla pipeline PUSH.',
      createdAt: now,
      updatedAt: now,
    };
    removePullPipelineMembership(lead.contactId);
    pullPipelineStore.unshift(pullItem);
    if (contact) {
      const tags = new Set(contact.tags ?? []);
      tags.delete('PROSPECT');
      tags.add('CLIENTE_ATTIVO');
      const index = contactsStore.findIndex((item) => item.id === contact.id);
      contactsStore[index] = normalizeContact({ ...contact, isActive: true, tags: Array.from(tags) });
    }
    return { lead, item: pullItem };
  },
  async promoteToPull(payload: PromotionRequest): Promise<PromotionResponse> {
    const lead = leadsStore.find((item) => item.contactId === payload.contactId);
    const contact = contactsStore.find((item) => item.id === payload.contactId);
    if (!lead || !contact) {
      throw new Error('Lead o contatto non trovato per la promozione');
    }
    const leadIndex = leadsStore.findIndex((item) => item.id === lead.id);
    const [removedLead] = leadIndex !== -1 ? leadsStore.splice(leadIndex, 1) : [lead];
    const now = new Date().toISOString();
    const pullStatus = (payload.toStage as PullPipelineStatus) ?? 'NUOVO_ORDINE';
    const existingPullIndex = pullPipelineStore.findIndex((item) => item.contactId === payload.contactId);
    const basePullItem: PullPipelineItem = existingPullIndex !== -1
      ? pullPipelineStore[existingPullIndex]
      : {
          id: generateId('pl'),
          contactId: payload.contactId,
          contactName: `${contact.firstName} ${contact.lastName}`.trim(),
          ownerId: removedLead.ownerId,
          ownerName: USER_NAMES[removedLead.ownerId] ?? removedLead.ownerId,
          territory: removedLead.territory ?? contact.territory,
          status: pullStatus,
          expectedValue: removedLead.value ?? removedLead.valueSummary?.amount ?? 0,
          lastOrderDate: contact.lastOrderDate,
          notes: payload.note ?? 'Promosso dalla pipeline PUSH.',
          createdAt: existingPullIndex !== -1 ? pullPipelineStore[existingPullIndex].createdAt : now,
          updatedAt: now,
        };

    const pullItem: PullPipelineItem = {
      ...basePullItem,
      ownerId: removedLead.ownerId,
      ownerName: USER_NAMES[removedLead.ownerId] ?? removedLead.ownerId,
      territory: removedLead.territory ?? contact.territory,
      status: pullStatus,
      expectedValue: removedLead.value ?? removedLead.valueSummary?.amount ?? 0,
      lastOrderDate: contact.lastOrderDate,
      notes: payload.note ?? basePullItem.notes ?? 'Promosso dalla pipeline PUSH.',
      updatedAt: now,
    };

    if (existingPullIndex !== -1) {
      pullPipelineStore.splice(existingPullIndex, 1);
    }
    pullPipelineStore.unshift(pullItem);

    const tags = new Set(contact.tags ?? []);
    tags.delete('PROSPECT');
    tags.add('CLIENTE_ATTIVO');

    const pushClientType = removedLead.clientType ?? resolveStoredClientType(contact);
    let pipelineStates = updateContactPipelineStates(
      contact,
      'PUSH',
      'ATTIVO',
      pushClientType ? { clientType: pushClientType } : undefined,
    );
    pipelineStates = updateContactPipelineStates(
      { ...contact, pipelineStates },
      'PULL',
      pullStatus,
      pushClientType ? { clientType: pushClientType } : undefined,
    );

    const updatedContact = normalizeContact({
      ...contact,
      isActive: true,
      tags: Array.from(tags),
      clientType: pushClientType ?? contact.clientType,
      pipelineStates,
    });
    const contactIndex = contactsStore.findIndex((item) => item.id === contact.id);
    contactsStore[contactIndex] = updatedContact;

    const membership = buildMembership({
      contactId: payload.contactId,
      pipeline: 'PULL',
      stage: pullItem.status,
      isActive: true,
      activatedAt: now,
      extras: pushClientType ? { clientType: pushClientType } : undefined,
    });

    const historyEntry = createHistoryEntry({
      contactId: payload.contactId,
      pipeline: 'PULL',
      stage: pullItem.status,
      fromStatus: contact.isActive ? 'CLIENTE_ATTIVO' : 'PROSPECT',
      toStatus: 'CLIENTE_ATTIVO',
      note: payload.note,
    });

    return {
      contactId: payload.contactId,
      pipeline: 'PULL',
      stage: pullItem.status,
      tags: updatedContact.tags ?? [],
      membership,
      historyEntry,
    } satisfies PromotionResponse;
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
  async getPipelineMetrics(arg: 'PUSH' | 'PULL' | AnalyticsFilterParams = 'PUSH') {
    if (typeof arg === 'string') {
      return arg === 'PULL' ? computePullMetrics() : computePushMetrics();
    }
    if (arg && typeof arg === 'object' && 'pipeline' in arg) {
      const pipeline = (arg as { pipeline?: 'PUSH' | 'PULL' }).pipeline === 'PULL' ? 'PULL' : 'PUSH';
      return pipeline === 'PULL' ? computePullMetrics() : computePushMetrics();
    }
    return mockPipelineMetrics;
  },
  async getPipelineSummary(arg: 'PUSH' | 'PULL' | AnalyticsFilterParams = 'PUSH') {
    if (typeof arg === 'string') {
      return arg === 'PULL' ? computePullSummary() : computePushSummary();
    }
    if (arg && typeof arg === 'object' && 'pipeline' in arg) {
      const pipeline = (arg as { pipeline?: 'PUSH' | 'PULL' }).pipeline === 'PULL' ? 'PULL' : 'PUSH';
      return pipeline === 'PULL' ? computePullSummary() : computePushSummary();
    }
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
    const territoryFilter = params.territory && params.territory !== 'ALL' ? params.territory : undefined;
    const base: CategoryPerformanceEntry[] = territoryFilter
      ? mockCategoryPerformance.filter((entry) => entry.territory === territoryFilter)
      : mockCategoryPerformance;

    const totals = base.reduce<Record<string, number>>((acc, entry) => {
      acc[entry.territory] = (acc[entry.territory] ?? 0) + entry.value;
      acc.ALL = (acc.ALL ?? 0) + entry.value;
      return acc;
    }, {});

    return base.map((entry) => {
      const territoryTotal = totals[entry.territory] ?? totals.ALL ?? 0;
      const share = territoryTotal > 0 ? entry.value / territoryTotal : 0;
      return {
        category: entry.category,
        territory: entry.territory,
        value: entry.value,
        deltaAbs: entry.deltaAbs,
        deltaPct: entry.deltaPct,
        share,
      } satisfies CategoryMixRow;
    });
  },
  async getTrend(_params: AnalyticsFilterParams = {}) {
    return mockTrendPoints as TrendPoint[];
  },
  async getSeasonality(_params: AnalyticsFilterParams = {}) {
    if (!mockSeasonality.length) {
      return [] as SeasonalityEntry[];
    }
    const values = mockSeasonality.map((item) => item.value);
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    const variance =
      values.reduce((acc, value) => acc + Math.pow(value - mean, 2), 0) /
      (values.length || 1);
    const fallbackSigma = Math.sqrt(variance);

    return mockSeasonality.map((entry) => ({
      ...entry,
      stability: entry.stability ?? fallbackSigma,
    })) as SeasonalityEntry[];
  },
  async getCohort(params: AnalyticsFilterParams = {}) {
    const scope = params.scope === 'monthly' ? 'monthly' : 'weekly';
    const dataset = scope === 'monthly' ? mockCohortMonthly : mockCohortWeekly;
    return dataset.map((row) => ({ ...row })) as CohortRetentionRow[];
  },
  async getRfmMix() {
    return [...mockRfmMix] as RfmMixSegment[];
  },
  async getJournal(params: GetJournalParams = {}): Promise<JournalEntry[]> {
    const { contactId, pipeline, limit } = params;
    let entries = [...journalStore].sort(
      (a, b) => new Date(b.at).getTime() - new Date(a.at).getTime(),
    );
    if (contactId) {
      entries = entries.filter((entry) => entry.contact_id === contactId);
    }
    if (pipeline) {
      entries = entries.filter((entry) => {
        const candidates = [entry.pipeline_type, entry.from_pipeline, entry.to_pipeline].filter(
          (value): value is PipelineType => Boolean(value),
        );
        return candidates.includes(pipeline);
      });
    }
    if (typeof limit === 'number') {
      entries = entries.slice(0, limit);
    }
    return entries;
  },
  async postJournalEvent(payload: PostJournalEventPayload): Promise<JournalEntry> {
    const pipeline = payload.pipeline_type ?? null;
    const eventPayload: Record<string, unknown> = payload.payload ? { ...payload.payload } : {};
    if (payload.note) {
      eventPayload.note = payload.note;
    }
    const entry: JournalEntry = {
      id: generateId('jr'),
      contact_id: payload.contact_id,
      from_pipeline: pipeline,
      to_pipeline: pipeline,
      pipeline_type: pipeline,
      type: payload.type,
      performed_by: payload.performed_by ?? 'mock-user',
      at: payload.performed_at ?? new Date().toISOString(),
      from_stage: payload.from_stage ?? null,
      to_stage: payload.to_stage ?? null,
      note: payload.note ?? null,
      payload: Object.keys(eventPayload).length ? eventPayload : undefined,
    };
    journalStore.unshift(entry);
    journalStore.sort(
      (a, b) => new Date(b.at).getTime() - new Date(a.at).getTime(),
    );
    if (import.meta.env.DEV) {
      console.info('[mockApi] journal event appended', entry);
    }
    return entry;
  },
  async getRecommendations(params: GetRecommendationsParams = {}): Promise<Recommendation[]> {
    const { accountId, pipeline, limit } = params;
    if (!accountId) {
      return [];
    }

    const contact = contactsStore.find((item) => item.id === accountId);
    if (!contact) {
      return [];
    }

    const resolvePriority = (segment?: string): 1 | 2 | 3 => {
      if (!segment) {
        return 3;
      }
      const normalized = segment.toLowerCase();
      if (normalized === 'a' || normalized.includes('loyal')) {
        return 1;
      }
      if (normalized === 'b' || normalized.includes('promising')) {
        return 2;
      }
      return 3;
    };

    const addDays = (days: number): string => {
      const base = new Date();
      base.setDate(base.getDate() + days);
      return base.toISOString();
    };

    const resolvePushStage = (): LeadStatus => {
      const lead = leadsStore.find((item) => item.contactId === accountId);
      return lead?.status ?? 'NUOVI';
    };

    const resolvePullStage = (): PullPipelineStatus => {
      const item = pullPipelineStore.find((entry) => entry.contactId === accountId);
      return item?.status ?? 'NUOVO_ORDINE';
    };

    const priority = resolvePriority(contact.rfm?.segment);

    const stageTemplates: Record<string, Array<{ type: Recommendation['type']; label: string; reason: string; dueInDays?: number; priorityOffset?: number }>> = {
      NUOVI: [
        {
          type: 'follow_up',
          label: 'Contatta il lead entro 48h',
          reason: 'Lead nuovo: pianifica una chiamata o visita entro 24-48 ore.',
          dueInDays: 2,
        },
        {
          type: 'next_best_action',
          label: 'Registra la prossima visita',
          reason: 'Conferma il prossimo touchpoint per consolidare la relazione.',
          priorityOffset: 1,
        },
      ],
      QUALIFICATI: [
        {
          type: 'next_best_action',
          label: 'Invia brochure prodotti',
          reason: 'Lead qualificato: condividi materiali mirati con il decision maker.',
        },
        {
          type: 'cross_sell',
          label: 'Suggerisci kit dedicato',
          reason: 'Clienti simili apprezzano bundle di prova personalizzati.',
          priorityOffset: 1,
        },
      ],
      PROPOSTA: [
        {
          type: 'next_best_action',
          label: 'Personalizza l’offerta',
          reason: 'Adatta il preventivo con riferimenti a casi simili del settore.',
        },
        {
          type: 'cross_sell',
          label: 'Evidenzia prodotti complementari',
          reason: 'Mostra cosa acquistano clienti simili per aumentare lo scontrino medio.',
          priorityOffset: 1,
        },
      ],
      NEGOZIAZIONE: [
        {
          type: 'retention',
          label: 'Proponi beneficio mirato',
          reason: 'Valuta sconto, estensione o bonus per superare le ultime obiezioni.',
        },
        {
          type: 'follow_up',
          label: 'Agenda un richiamo di verifica',
          reason: 'Concorda un momento per chiudere i dettagli della trattativa.',
          dueInDays: 3,
          priorityOffset: 1,
        },
      ],
      ATTIVO: [
        {
          type: 'cross_sell',
          label: 'Upsell hardware o nuove linee',
          reason: 'Cliente attivo: proponi upgrade premium o bundle stagionali.',
        },
        {
          type: 'next_best_action',
          label: 'Promuovi best seller in catalogo',
          reason: 'Suggerisci prodotti speciali per aumentare la frequenza di acquisto.',
          priorityOffset: 1,
        },
      ],
      PERSO: [
        {
          type: 'follow_up',
          label: 'Pianifica re-engagement tra 30 giorni',
          reason: 'Lead perso: prevedi un contatto con nuova proposta di valore.',
          dueInDays: 30,
        },
        {
          type: 'retention',
          label: 'Analizza feedback di chiusura',
          reason: 'Raccogli insight per ottimizzare prossime offerte.',
          priorityOffset: 1,
        },
      ],
      NUOVO_ORDINE: [
        {
          type: 'next_best_action',
          label: 'Conferma disponibilità prodotto',
          reason: 'Ordine nuovo: verifica stock e comunica tempi di evasione.',
        },
      ],
      IN_LAVORAZIONE: [
        {
          type: 'follow_up',
          label: 'Allinea il team logistica',
          reason: 'Aggiorna il cliente sullo stato di lavorazione dell’ordine.',
        },
      ],
      EVASO: [
        {
          type: 'cross_sell',
          label: 'Suggerisci riordino mirato',
          reason: 'Ordine evaso: proponi articoli complementari per il prossimo acquisto.',
        },
      ],
      NON_EVASO: [
        {
          type: 'retention',
          label: 'Risolvi i motivi della mancata evasione',
          reason: 'Identifica criticità e pianifica un piano di recupero.',
        },
      ],
    };

    const stageCandidates: string[] = [];
    if (!pipeline || pipeline === 'PUSH') {
      stageCandidates.push(resolvePushStage());
    }
    if (!pipeline || pipeline === 'PULL') {
      stageCandidates.push(resolvePullStage());
    }

    const templates = stageCandidates.reduce<Recommendation[]>((acc, stageValue) => {
      const stageKey = stageValue in stageTemplates ? stageValue : undefined;
      if (!stageKey) {
        return acc;
      }
      const entries = stageTemplates[stageKey];
      const pipelineForStage: PipelineType = stageKey in { NUOVO_ORDINE: true, IN_LAVORAZIONE: true, EVASO: true, NON_EVASO: true }
        ? 'PULL'
        : 'PUSH';
      entries.forEach((template) => {
        const templatePriority = (template.priorityOffset
          ? Math.min(priority + template.priorityOffset, 3)
          : priority) as 1 | 2 | 3;
        acc.push({
          id: generateId('rec'),
          accountId,
          pipeline: pipelineForStage,
          type: template.type,
          label: template.label,
          reason: template.reason,
          priority: templatePriority,
          suggested_due_at: template.dueInDays ? addDays(template.dueInDays) : undefined,
        });
      });
      return acc;
    }, []);

    const recommendations = templates.length ? templates : mockRecommendations.map((item) => ({ ...item, accountId }));

    if (typeof limit === 'number') {
      return recommendations.slice(0, limit);
    }
    return recommendations;
  },
  async getPivot(params: GetPivotParams): Promise<PivotResult> {
    return {
      ...mockPivotResult,
      query: params.query,
    };
  },
  async getMyPermissions(): Promise<PermissionFlags> {
    const role = activeMockUserRole ?? '';
    const canArchive = import.meta.env.DEV || ARCHIVE_ENABLED_ROLES.has(role);
    const canTransition = true;
    return {
      canArchive,
      archive: canArchive,
      canTransition,
      transition: canTransition,
    } satisfies PermissionFlags;
  },
  async getContactMembership(contactId: string): Promise<ContactMembershipResponse> {
    const memberships = [
      findExistingMembership(contactId, 'PUSH'),
      findExistingMembership(contactId, 'PULL'),
    ].filter(Boolean) as MembershipInfo[];

    const activeMembership = memberships.find((membership) => membership.isActive) ?? memberships[0] ?? null;
    const updatedAt = activeMembership
      ? activeMembership.isActive
        ? activeMembership.activatedAt ?? null
        : activeMembership.deactivatedAt ?? activeMembership.activatedAt ?? null
      : null;

    return {
      exists: Boolean(activeMembership),
      pipeline: activeMembership?.pipeline ?? null,
      stage: activeMembership?.stage ?? null,
      updatedAt,
    } satisfies ContactMembershipResponse;
  },
  async archiveContact(contactId: string, payload: ArchiveRequest): Promise<ArchiveResponse> {
    const contactIndex = contactsStore.findIndex((item) => item.id === contactId);
    if (contactIndex === -1) {
      throw new Error('Contatto non trovato');
    }
    const contact = contactsStore[contactIndex];
    const requiresApproval = false;
    let membership: MembershipInfo | null = null;
    let pipeline: PipelineType;
    let stage: string;
    const isPositiveArchive =
      payload.reason === 'Successfully' || payload.reason === 'SUCCESSO_CLIENTE_ATTIVO';

    const leadIndex = leadsStore.findIndex((item) => item.contactId === contactId);
    if (leadIndex !== -1) {
      pipeline = 'PUSH';
      const [removedLead] = leadsStore.splice(leadIndex, 1);
      stage = removedLead.status;
      membership = buildMembership({
        contactId,
        pipeline,
        stage,
        isActive: false,
        activatedAt: removedLead.createdAt,
      });
      if (stage === 'ATTIVO') {
        const updatedTags = new Set(contact.tags ?? []);
        if (isPositiveArchive) {
          updatedTags.add('CLIENTE_ATTIVO');
          contactsStore[contactIndex] = normalizeContact({
            ...contact,
            isActive: true,
            tags: Array.from(updatedTags),
          });
        } else {
          updatedTags.delete('CLIENTE_ATTIVO');
          contactsStore[contactIndex] = normalizeContact({
            ...contact,
            isActive: false,
            tags: Array.from(updatedTags),
          });
        }
      } else if (!isPositiveArchive) {
        contactsStore[contactIndex] = normalizeContact({
          ...contact,
          isActive: false,
        });
      }
    } else {
      const pullIndex = pullPipelineStore.findIndex((item) => item.contactId === contactId);
      if (pullIndex === -1) {
        throw new Error('Cliente non trovato nella pipeline PULL');
      }
      pipeline = 'PULL';
      const [removedItem] = pullPipelineStore.splice(pullIndex, 1);
      stage = removedItem.status;
      membership = buildMembership({
        contactId,
        pipeline,
        stage,
        isActive: false,
        activatedAt: removedItem.createdAt,
      });
      const updatedTags = new Set(contact.tags ?? []);
      if (isPositiveArchive && isSuccessOnly(pipeline, stage)) {
        updatedTags.add('CLIENTE_ATTIVO');
        contactsStore[contactIndex] = normalizeContact({
          ...contact,
          isActive: true,
          tags: Array.from(updatedTags),
        });
      } else {
        updatedTags.delete('CLIENTE_ATTIVO');
        contactsStore[contactIndex] = normalizeContact({
          ...contact,
          isActive: false,
          tags: Array.from(updatedTags),
        });
      }
    }

    const historyEntry = createHistoryEntry({
      contactId,
      pipeline,
      stage,
      fromStatus: contact.isActive ? 'CLIENTE_ATTIVO' : null,
      toStatus: requiresApproval ? 'IN_APPROVAZIONE_ARCHIVIAZIONE' : 'ARCHIVIATO',
      note: payload.note ?? payload.reason,
    });

    const journalPayload: Record<string, unknown> = {
      reason: payload.reason,
      note: payload.note ?? null,
      stage,
    };

    await this.postJournalEvent({
      contact_id: contactId,
      pipeline_type: pipeline,
      type: 'archive_requested',
      from_stage: stage,
      to_stage: null,
      note: payload.note ?? undefined,
      performed_by: 'mock-user',
      performed_at: new Date().toISOString(),
      payload: journalPayload,
    });

    if (!requiresApproval) {
      await this.postJournalEvent({
        contact_id: contactId,
        pipeline_type: pipeline,
        type: 'archive_approved',
        from_stage: stage,
        to_stage: null,
        note: payload.note ?? undefined,
        performed_by: 'mock-user',
        performed_at: new Date().toISOString(),
        payload: journalPayload,
      });
    }

    return {
      contactId,
      pipeline,
      stage,
      requiresApproval,
      membership,
      historyEntry,
    } satisfies ArchiveResponse;
  },
};
