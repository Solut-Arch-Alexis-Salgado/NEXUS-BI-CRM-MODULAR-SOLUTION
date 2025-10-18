import type {
  Contact,
  Lead,
  LeadStatus,
  OrderStatus,
  PipelineType,
  PivotQuery,
  PullPipelineItem,
  PullPipelineStatus,
  Territory,
  TerritoryFilter,
  JournalEventType,
  JournalEntry,
} from '../types';

export type CohortScope = 'weekly' | 'monthly';

export type QueryParamValue = string | number | boolean | undefined;
export type QueryParamInput = QueryParamValue | QueryParamValue[];

export interface AnalyticsFilterParams {
  territory?: TerritoryFilter;
  scope?: string;
  segment?: string;
  range?: string;
  ownerId?: string;
  [key: string]: QueryParamInput;
}

export type GetAccountSnapshotsParams = AnalyticsFilterParams;

export interface GetKpisParams extends AnalyticsFilterParams {
  metricKeys?: string[];
}

export interface GetPivotParams {
  query: PivotQuery;
  filters?: AnalyticsFilterParams;
}

export interface ContactFilters {
  q?: string;
  region?: string;
  province?: string;
  tags?: string[];
  segment?: string;
  clusterClienti?: string;
  clusterProdotti?: string;
  ownerId?: string;
  territory?: TerritoryFilter;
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

export interface CreateContactMembershipPayload {
  pipeline: PipelineType;
  stage?: string | null;
  note?: string | null;
}

export interface UpdatePullPipelineStagePayload {
  itemId: string;
  status: PullPipelineStatus;
}

export interface PromoteLeadPayload {
  leadId: string;
  targetStatus?: PullPipelineStatus;
}

export interface MembershipInfo {
  pipeline: PipelineType;
  stage: string;
  isActive: boolean;
  activatedAt?: string;
  deactivatedAt?: string | null;
}

export interface ContactStatusHistoryEntry {
  id: string;
  contactId: string;
  changedByUserId?: string | null;
  fromStatus?: string | null;
  toStatus?: string | null;
  pipelineType: PipelineType;
  stage?: string | null;
  note?: string | null;
  createdAt: string;
}

export interface PromotionRequest {
  contactId: string;
  fromPipeline: PipelineType;
  fromStage: LeadStatus | string;
  toPipeline: PipelineType;
  toStage: PullPipelineStatus | string;
  note?: string;
}

export interface PromotionResponse {
  contactId: string;
  pipeline: PipelineType;
  stage: string;
  tags: string[];
  membership: MembershipInfo;
  historyEntry: ContactStatusHistoryEntry;
}

export type ArchiveReason =
  | 'NESSUNA_RISPOSTA'
  | 'BUDGET_INSUFFICIENTE'
  | 'NON_INTERESSATO'
  | 'TEST'
  | 'ALTRO'
  | 'SUCCESSO_CLIENTE_ATTIVO'
  | 'Not Qualified'
  | 'Successfully'
  | 'Non ci conosce'
  | 'Contratto esclusività'
  | 'Budget insufficiente'
  | 'Timing non appropriato'
  | 'Prodotto non compatibile'
  | 'Non è interessato';

export interface ArchiveRequest {
  reason: ArchiveReason;
  note?: string | null;
}

export interface ArchiveResponse {
  contactId: string;
  pipeline: PipelineType;
  stage: string;
  requiresApproval: boolean;
  membership?: MembershipInfo | null;
  historyEntry: ContactStatusHistoryEntry;
}

export interface PermissionFlags {
  canArchive?: boolean;
  archive?: boolean;
  canTransition?: boolean;
  transition?: boolean;
  promote?: boolean;
  archive_immediate?: boolean;
  archive_request?: boolean;
  approve_archive?: boolean;
  reject_archive?: boolean;
}

export interface PermissionsResponse {
  userId: string;
  role: string;
  canonicalRole: string;
  permissions: PermissionFlags;
}

export interface ContactMembershipResponse {
  exists: boolean;
  pipeline?: PipelineType | null;
  stage?: string | null;
  updatedAt?: string | null;
}

export interface CreateMembershipResponse extends ContactMembershipResponse {
  idempotencyKey: string;
  membership?: MembershipInfo;
  lead?: Lead;
  pullItem?: PullPipelineItem;
  journalEntry?: JournalEntry;
}

export interface PostJournalEventPayload {
  contact_id: string;
  pipeline_type?: PipelineType;
  type: JournalEventType;
  performed_at?: string;
  performed_by?: string;
  from_stage?: string | null;
  to_stage?: string | null;
  note?: string | null;
  payload?: Record<string, unknown>;
}

export interface GetJournalParams {
  contactId?: string;
  pipeline?: PipelineType;
  limit?: number;
}

export interface GetRecommendationsParams {
  accountId?: string;
  pipeline?: PipelineType;
  territory?: TerritoryFilter;
  limit?: number;
}

// ANCHOR: API_TYPES_JOURNAL_BEGIN
export interface PipelineTransitionResponse {
  ok: boolean;
  journal_id?: string;
}

export interface PromotionResponse {
  journal_id?: string;
}

export interface ArchiveResponse {
  journal_id?: string;
}

export interface CreateMembershipResponse {
  journal_id?: string;
}
// ANCHOR: API_TYPES_JOURNAL_END
