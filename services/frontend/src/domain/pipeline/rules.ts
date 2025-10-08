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
