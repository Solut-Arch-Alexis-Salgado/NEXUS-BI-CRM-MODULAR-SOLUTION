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
  NUOVI_LEAD: ['Interesse iniziale', 'Richiesta informazioni'],
  QUALIFICATI: ['Budget confermato/stimato', 'Decision maker identificato'],
  PROPOSTA: ['Proposta inviata', 'Call/Meeting programmato'],
  NEGOZIAZIONE: ['Contratto/Ordine in revisione', 'Termini negoziati'],
  ATTIVO: ['Vendita conclusa', 'Upsell effettuato'],
  DEFAULT: ['Aggiornamento pipeline'],
} as const;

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
