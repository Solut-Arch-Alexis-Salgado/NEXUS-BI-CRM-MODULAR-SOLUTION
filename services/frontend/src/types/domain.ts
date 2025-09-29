export type Territory = 'FRANCESCO' | 'JOHN' | 'IVAN_CEO';
export type TerritoryFilter = Territory | 'ALL';

export type UserRole = 'CEO' | 'BACKOFFICE' | 'SALES_MANAGER' | 'SALES_REP';

export type LeadStatus = 'NEW' | 'QUALIFY' | 'NEGOTIATE' | 'CONFIRM' | 'WON' | 'LOST';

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

export interface Contact {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  ownerId: string;
  company?: string;
  companyName?: string;
  phone?: string;
  territory: Territory;
  region?: string;
  province?: string;
  lifetimeValue?: number;
  lastOrderDate?: string;
  tags?: string[];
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
  contactId: string;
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

export const PIPELINE_STAGES: SalesStageDefinition[] = [
  {
    status: 'NEW',
    label: 'Nuovi',
    probability: 0.05,
    description: 'Lead appena creati in attesa di qualifica.'
  },
  {
    status: 'QUALIFY',
    label: 'Qualifica',
    probability: 0.2,
    description: 'Lead valutati rapidamente per capire se proseguire.'
  },
  {
    status: 'NEGOTIATE',
    label: 'Negoziazione',
    probability: 0.55,
    description: 'Trattativa commerciale attiva con proposte e controfferte.'
  },
  {
    status: 'CONFIRM',
    label: 'Conferma',
    probability: 0.75,
    description: 'Conferma finale in attesa di ordine o firma.'
  },
  {
    status: 'WON',
    label: 'Vinti',
    probability: 1,
    description: 'Lead convertito in ordine con successo.'
  },
  {
    status: 'LOST',
    label: 'Persi',
    probability: 0,
    description: 'Lead archiviati per mancata conversione.'
  }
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