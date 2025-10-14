export type Territory = 'FRANCESCO' | 'JOHN' | 'IVAN_CEO';
export type TerritoryFilter = Territory | 'ALL';

export type UserRole = 'CEO' | 'BACKOFFICE' | 'SALES_MANAGER' | 'SALES_REP';

export type ClientType = 'Tabaccheria' | 'Negoziante' | 'Distributore' | 'Corporate';

export type LeadStatus =
  | 'NUOVI'
  | 'QUALIFICATI'
  | 'PROPOSTA'
  | 'NEGOZIAZIONE'
  | 'ATTIVO'
  | 'PERSO';

export type PullPipelineStatus = 'NUOVO_ORDINE' | 'IN_LAVORAZIONE' | 'EVASO' | 'NON_EVASO';

export type PipelineType = 'PUSH' | 'PULL';

export type OrderStatus = 'DRAFT' | 'CONFIRM' | 'SUBMITTED';

export type ProposalStatus = 'DRAFT' | 'SENT' | 'SIGNED' | 'REJECTED';

export type InteractionType = 'CALL' | 'EMAIL' | 'VISIT' | 'MEETING' | 'NOTE' | 'MESSAGE';

export type InteractionOutcome = 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL';

export interface User {
  id: string;
  email: string;
  firstName?: string;
  lastName?: string;
  role?: UserRole;
  territories?: Territory[];
}

export interface RfmScore {
  recencyDays: number;
  frequency: number;
  monetary: number;
  segment: string;
}

export interface CustomerClusters {
  clienti: string;
  prodotti: string;
}

export interface ContactPipelineState {
  pipeline: PipelineType;
  stage: string;
  isActive: boolean;
  activatedAt?: string | null;
  updatedAt?: string | null;
  extras?: {
    clientType?: ClientType;
  };
}

export interface Contact {
  id: string;
  fullName?: string;
  firstName: string;
  lastName: string;
  email: string;
  ownerId: string;
  clientType?: ClientType;
  company?: string;
  companyName?: string;
  phone?: string;
  territory: Territory;
  region?: string;
  province?: string;
  lifetimeValue?: number;
  lastOrderDate?: string;
  lastOrderValue?: number;
  isActive?: boolean;
  isClosed?: boolean;
  closedReason?: string | null;
  closedNote?: string | null;
  tags?: string[];
  pipelineStates?: ContactPipelineState[];
  rfm?: RfmScore;
  clusters?: CustomerClusters;
}

export interface LeadValueSummary {
  amount: number;
  currency: string;
}

export interface LeadTimelineEvent {
  id: string;
  at: string;
  channel: 'CALL' | 'MESSAGE' | 'VISIT' | 'EMAIL';
  summary: string;
  meta?: Record<string, unknown>;
}

export interface LeadReminder {
  nextAt: string | null;
  snoozedUntil: string | null;
}

export interface Lead {
  id: string;
  title: string;
  status: LeadStatus;
  ownerId: string;
  ownerName?: string;
  contactId: string;
  clientType?: ClientType;
  territory?: Territory;
  value?: number;
  valueSummary?: LeadValueSummary;
  expectedCloseDate?: string;
  createdAt: string;
  updatedAt: string;
  productInterests?: string[];
  probability?: number;
  notes?: string;
  timeline?: LeadTimelineEvent[];
  reminder?: LeadReminder | null;
  stage?: LeadStatus;
}

export interface Proposal {
  id: string;
  version: number;
  value: number;
  ownerId: string;
  leadId: string;
  status: ProposalStatus;
  issuedAt?: string;
}

export interface Product {
  product_uuid: string;
  nome_prodotto: string;
  categoria: string;
  classe_prodotto?: string;
  price?: number;
}

export interface OrderLine {
  id: string;
  orderId: string;
  product_uuid: string;
  quantity: number;
  unitPrice: number;
  product?: Product;
}

export interface Order {
  id: string;
  orderDate: string;
  status: OrderStatus;
  totalValue: number;
  ownerId: string;
  contactId: string;
  territory?: Territory;
  lines: OrderLine[];
  approvedById?: string;
  history?: {
    at: string;
    status: OrderStatus;
  }[];
}

export interface Visit {
  id: string;
  visitDate: string;
  ownerId: string;
  contactId: string;
  location?: string;
  notes?: string;
}

export interface Interaction {
  id: string;
  type: InteractionType;
  date: string;
  ownerId: string;
  contactId: string;
  leadId?: string;
  summary?: string;
  outcome?: InteractionOutcome;
}

export interface AccountSnapshot {
  contact: Contact;
  lastOrder?: Order;
  openLeads: Lead[];
  recentInteractions: Interaction[];
}

export interface SalesStageDefinition {
  status: LeadStatus;
  label: string;
  probability: number;
  description: string;
}

export const PIPELINE_PUSH_STAGES: SalesStageDefinition[] = [
  {
    status: 'NUOVI',
    label: 'Nuovi Lead',
    probability: 0.05,
    description: 'Lead appena creati in attesa di qualifica.',
  },
  {
    status: 'QUALIFICATI',
    label: 'Qualificati',
    probability: 0.2,
    description: 'Lead validati e pronti per ricevere una proposta commerciale.',
  },
  {
    status: 'PROPOSTA',
    label: 'Proposta',
    probability: 0.45,
    description: 'Offerta inviata al prospect in attesa di riscontro.',
  },
  {
    status: 'NEGOZIAZIONE',
    label: 'Negoziazione',
    probability: 0.65,
    description: 'Trattativa commerciale attiva con controfferte e revisione ordini.',
  },
  {
    status: 'ATTIVO',
    label: 'Won',
    probability: 1,
    description: 'Cliente attivo con relazione commerciale avviata.',
  },
  {
    status: 'PERSO',
    label: 'Lost',
    probability: 0,
    description: 'Lead archiviato per mancata conversione.',
  },
];

export interface PipelineColumn {
  stage: SalesStageDefinition;
  leads: Lead[];
  totalValue: number;
}

export interface PipelineSummary {
  totalLeads: number;
  weightedPipeline: number;
  forecastNext90Days: number;
  stageCounts: Record<LeadStatus, number>;
}

export interface PullPipelineItem {
  id: string;
  contactId: string;
  contactName?: string;
  ownerId: string;
  ownerName?: string;
  territory?: Territory;
  status: PullPipelineStatus;
  expectedValue?: number;
  lastOrderDate?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PullPipelineColumn {
  status: PullPipelineStatus;
  label: string;
  description: string;
  items: PullPipelineItem[];
}

export interface PullPipelineSummary {
  totalClients: number;
  fulfilledRatio: number;
  openOrders: number;
  stageCounts: Record<PullPipelineStatus, number>;
}

export interface PullPipelineMetricsSnapshot {
  status: PullPipelineStatus;
  clientCount: number;
  totalValue: number;
}

export const PIPELINE_PULL_COLUMNS: PullPipelineColumn[] = [
  {
    status: 'NUOVO_ORDINE',
    label: 'Nuovo ordine',
    description: 'Richieste clienti attivi appena inserite.',
    items: [],
  },
  {
    status: 'IN_LAVORAZIONE',
    label: 'In lavorazione',
    description: 'Ordini in gestione operativa dal backoffice.',
    items: [],
  },
  {
    status: 'EVASO',
    label: 'Evaso',
    description: 'Ordini evasi e pronti alla consegna.',
    items: [],
  },
  {
    status: 'NON_EVASO',
    label: 'Non evaso',
    description: 'Ordini critici da recuperare.',
    items: [],
  },
];

export type JournalEventType =
  | 'stage_transition'
  | 'lead_recycle'
  | 'rework'
  | 'order_reopen'
  | 'archive_requested'
  | 'archive_approved'
  | 'archive_rejected';

export interface JournalEntry {
  id: string;
  type: JournalEventType;
  contact_id: string;
  from_pipeline?: PipelineType | null;
  from_stage?: string | null;
  to_pipeline?: PipelineType | null;
  to_stage?: string | null;
  pipeline_type?: PipelineType | null;
  performed_by?: string | null;
  at: string;
  note?: string | null;
  payload?: Record<string, unknown>;
}

export type RecommendationType = 'next_best_action' | 'cross_sell' | 'retention' | 'follow_up';

export interface Recommendation {
  id: string;
  type: RecommendationType;
  label: string;
  reason: string;
  priority: 1 | 2 | 3;
  suggested_due_at?: string;
  pipeline?: PipelineType;
  accountId?: string;
}
