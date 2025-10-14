import type { UnifiedPipelineStage } from './types';

export type PipelineTypeLiteral = 'PUSH' | 'PULL';

export type PipelineRules = Record<PipelineTypeLiteral, Record<string, string[]>>;

// derived from docs/rules/pipeline_rules_map.ts – keep in sync with docs.
export const PIPELINE_RULES: PipelineRules = {
  PUSH: {
    NUOVI: ['QUALIFICATI'],
    QUALIFICATI: ['PROPOSTA'],
    PROPOSTA: ['QUALIFICATI', 'NEGOZIAZIONE'],
    NEGOZIAZIONE: ['PROPOSTA', 'ATTIVO', 'PERSO'],
    ATTIVO: [],
    PERSO: ['QUALIFICATI'],
  },
  PULL: {
    NUOVO_ORDINE: ['IN_LAVORAZIONE'],
    IN_LAVORAZIONE: ['EVASO', 'NON_EVASO'],
    EVASO: [],
    NON_EVASO: ['IN_LAVORAZIONE'],
  },
};

export const getAllowedTransitions = (
  pipelineType: UnifiedPipelineStage['pipelineType'],
  stageId: string,
): string[] => PIPELINE_RULES[pipelineType]?.[stageId] ?? [];

export const MOVE_REASON_MAP = {
  NUOVI_LEAD: ['Lead qualificato', 'Dati di contatto confermati'],
  QUALIFICATI: ['Budget confermato', 'Decision maker identificato'],
  PROPOSTA: ['Proposta inviata', 'Incontro programmato'],
  NEGOZIAZIONE: ['Termini negoziati', 'Offerta aggiornata'],
  ATTIVO: ['Cliente attivato', 'Upsell effettuato'],
  DEFAULT: ['Aggiornamento pipeline'],
} as const;

export const MOVE_REASONS_BY_TARGET: Record<'WON' | 'LOST', string[]> = {
  WON: [
    'Proposta accettata',
    'Contratto firmato',
    'Vendita conclusa',
    'Upsell effettuato',
    'Crossell realizzato',
  ],
  LOST: [
    'Prezzo troppo alto',
    'Concorrenza più forte',
    'Bisogno non prioritario',
    'Timing non appropriato',
  ],
};

export type MoveReasonKey = keyof typeof MOVE_REASON_MAP;

const NORMALIZED_MOVE_STAGE: Record<string, MoveReasonKey> = {
  NUOVI: 'NUOVI_LEAD',
  NUOVI_LEAD: 'NUOVI_LEAD',
  QUALIFICATI: 'QUALIFICATI',
  PROPOSTA: 'PROPOSTA',
  NEGOZIAZIONE: 'NEGOZIAZIONE',
  ATTIVO: 'ATTIVO',
};

export const resolveMoveReasonKey = (stageId?: string | null): MoveReasonKey => {
  if (!stageId) {
    return 'DEFAULT';
  }
  return NORMALIZED_MOVE_STAGE[stageId] ?? 'DEFAULT';
};

type NegotiationTargetKey = keyof typeof MOVE_REASONS_BY_TARGET;

const resolveNegotiationTarget = (targetStageId?: string | null): NegotiationTargetKey | null => {
  if (!targetStageId) {
    return null;
  }
  const normalized = targetStageId.toUpperCase();
  if (normalized === 'ATTIVO' || normalized === 'WON') {
    return 'WON';
  }
  if (normalized === 'PERSO' || normalized === 'LOST') {
    return 'LOST';
  }
  return null;
};

export const getMoveReasons = (stageId: string, targetStageId?: string | null): string[] => {
  if (stageId === 'NEGOZIAZIONE') {
    const targetKey = resolveNegotiationTarget(targetStageId);
    if (targetKey) {
      return [...MOVE_REASONS_BY_TARGET[targetKey]];
    }
  }

  const key = resolveMoveReasonKey(stageId);
  const reasons = MOVE_REASON_MAP[key] ?? MOVE_REASON_MAP.DEFAULT;
  return [...reasons];
};
