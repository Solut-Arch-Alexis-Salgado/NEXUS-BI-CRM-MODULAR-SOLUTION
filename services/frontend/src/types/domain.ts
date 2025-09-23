export type Territory = 'FRANCESCO' | 'JOHN' | 'IVAN_ALL';

export type LeadStatus =
  | 'NEW'
  | 'CONTACTED'
  | 'QUALIFIED'
  | 'PROPOSAL_SENT'
  | 'NEGOTIATION'
  | 'WON'
  | 'LOST';

export type OrderStatus =
  | 'CREATED'
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'FULFILLED'
  | 'CANCELLED';

export type ProposalStatus = 'DRAFT' | 'SENT' | 'SIGNED' | 'REJECTED';

export type InteractionType = 'CALL' | 'EMAIL' | 'VISIT' | 'MEETING' | 'NOTE';

export type InteractionOutcome = 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL';

export interface User {
  id: string;
  email: string;
  firstName?: string;
  lastName?: string;
  role?: 'SALES_REP' | 'SALES_MANAGER' | 'BACKOFFICE';
  territories?: Territory[];
}

export interface Contact {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  ownerId: string;
  companyName?: string;
  phone?: string;
  territory: Territory;
  region?: string;
  lifetimeValue?: number;
  lastOrderDate?: string;
  tags?: string[];
}

export interface Lead {
  id: string;
  title: string;
  status: LeadStatus;
  ownerId: string;
  contactId: string;
  value?: number;
  expectedCloseDate?: string;
  createdAt: string;
  updatedAt: string;
  productInterests?: string[];
  probability?: number;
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
  lines: OrderLine[];
  approvedById?: string;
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
    label: 'Nuovi Lead',
    probability: 0.05,
    description: 'Lead generati dal marketing o importati, in attesa di primo contatto.'
  },
  {
    status: 'CONTACTED',
    label: 'Contatto Iniziale',
    probability: 0.15,
    description: 'Prima interazione registrata (call, email o visita).'
  },
  {
    status: 'QUALIFIED',
    label: 'Qualificati',
    probability: 0.35,
    description: 'Lead valutati come idonei e con bisogni definiti.'
  },
  {
    status: 'PROPOSAL_SENT',
    label: 'Proposta Inviata',
    probability: 0.55,
    description: 'Offerta commerciale inviata al cliente.'
  },
  {
    status: 'NEGOTIATION',
    label: 'Negoziazione',
    probability: 0.75,
    description: 'Trattativa attiva con controfferte o approvazioni richieste.'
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
}
