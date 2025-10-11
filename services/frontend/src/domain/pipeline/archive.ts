import type { ArchiveReason } from '../../lib';
import type { UnifiedPipelineStage } from './types';

// derived from docs/rules/business_rules_pipeline.md — keep in sync with docs.
export const ARCHIVE_REASON_MAP = {
  NUOVI_LEAD: ['Not Qualified'],
  INTERMEDI: [
    'Non è interessato',
    'Budget insufficiente',
    'Timing non appropriato',
    'Prodotto non compatibile',
  ],
  ATTIVO: ['Successfully'],
  DEFAULT: ['Non è interessato'],
} as const;

type ArchiveReasonMapKey = keyof typeof ARCHIVE_REASON_MAP;

const NORMALIZED_STAGE_KEYS: Record<string, ArchiveReasonMapKey> = {
  NUOVI: 'NUOVI_LEAD',
  NUOVI_LEAD: 'NUOVI_LEAD',
  QUALIFICATI: 'INTERMEDI',
  PROPOSTA: 'INTERMEDI',
  NEGOZIAZIONE: 'INTERMEDI',
  ATTIVO: 'ATTIVO',
};

const resolveArchiveReasonKey = (stageId?: string | null): ArchiveReasonMapKey => {
  if (!stageId) {
    return 'DEFAULT';
  }
  return NORMALIZED_STAGE_KEYS[stageId] ?? 'DEFAULT';
};

export const getFallbackArchiveReasonOptions = (
  stageId?: string | null,
): Array<{ value: ArchiveReason; label: string }> => {
  const key = resolveArchiveReasonKey(stageId);
  return ARCHIVE_REASON_MAP[key].map((reason) => ({ value: reason, label: reason }));
};

export const ARCHIVE_REASON_LABELS: Record<ArchiveReason, string> = {
  NESSUNA_RISPOSTA: 'Nessuna risposta',
  BUDGET_INSUFFICIENTE: 'Budget insufficiente',
  NON_INTERESSATO: 'Non interessato',
  TEST: 'Test',
  ALTRO: 'Altro',
  SUCCESSO_CLIENTE_ATTIVO: 'Archivia – Successfully',
  'Not Qualified': 'Not Qualified',
  Successfully: 'Successfully',
  'Non ci conosce': 'Non ci conosce',
  'Contratto esclusività': 'Contratto esclusività',
  'Budget insufficiente': 'Budget insufficiente',
  'Timing non appropriato': 'Timing non appropriato',
  'Prodotto non compatibile': 'Prodotto non compatibile',
  'Non è interessato': 'Non è interessato',
};

export const NEGATIVE_ARCHIVE_REASONS: readonly ArchiveReason[] = [
  'NESSUNA_RISPOSTA',
  'BUDGET_INSUFFICIENTE',
  'NON_INTERESSATO',
  'TEST',
  'ALTRO',
];

export const POSITIVE_ARCHIVE_REASON: ArchiveReason = 'SUCCESSO_CLIENTE_ATTIVO';

export const canArchiveSuccessfully = (
  pipelineType: UnifiedPipelineStage['pipelineType'],
  stageId: string,
): boolean =>
  (pipelineType === 'PUSH' && stageId === 'ATTIVO') ||
  (pipelineType === 'PULL' && stageId === 'EVASO');

export const getArchiveReasonOptions = ({
  pipelineType,
  stageId,
  includePositive = false,
}: {
  pipelineType?: UnifiedPipelineStage['pipelineType'];
  stageId?: string | null;
  includePositive?: boolean;
} = {}): Array<{ value: ArchiveReason; label: string }> => {
  const options = NEGATIVE_ARCHIVE_REASONS.map((reason) => ({
    value: reason,
    label: ARCHIVE_REASON_LABELS[reason],
  }));

  if (includePositive && pipelineType && stageId && canArchiveSuccessfully(pipelineType, stageId)) {
    return [
      { value: POSITIVE_ARCHIVE_REASON, label: ARCHIVE_REASON_LABELS[POSITIVE_ARCHIVE_REASON] },
      ...options,
    ];
  }

  return options;
};

export const getArchiveReasonLabel = (reason?: ArchiveReason | null): string | undefined => {
  if (!reason) {
    return undefined;
  }
  return ARCHIVE_REASON_LABELS[reason] ?? reason;
};
