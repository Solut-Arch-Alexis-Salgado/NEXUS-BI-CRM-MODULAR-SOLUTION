import type { PipelineType } from './types';

export type Outcome = 'success' | 'negative';

/**
 * Ragioni di archiviazione per contesto (pipeline:stage) e per outcome.
 * - success  = esito positivo (Won / Evaso)
 * - negative = perdita/abbandono (Lost o stadi intermedi)
 */
const REASONS_BY_CONTEXT: Record<Outcome, Record<string, string[]>> = {
  success: {
    'PULL:EVASO': ['Successfully'],
    'PUSH:ATTIVO': ['Successfully'],
  },
  negative: {
    'PUSH:NUOVI': ['Not Qualified'],
    'PUSH:QUALIFICATI': [
      'Non è interessato',
      'Budget insufficiente',
      'Timing non appropriato',
      'Prodotto non compatibile',
    ],
    'PUSH:PROPOSTA': [
      'Non è interessato',
      'Budget insufficiente',
      'Timing non appropriato',
      'Prodotto non compatibile',
    ],
    // *** Requisito chiave: Negoziazione→Lost usa SOLO ragioni negative ***
    'PUSH:NEGOZIAZIONE': [
      'Mancato accordo termini',
      'Esclusiva concorrente',
      'Budget insufficiente',
      'Timing non appropriato',
      'Prodotto/servizio non compatibile',
      'Decision maker non convinto',
    ],
    // PULL (intermedi)
    'PULL:NON_EVASO': [
      'Non è interessato',
      'Budget insufficiente',
      'Timing non appropriato',
      'Prodotto non compatibile',
    ],
  },
};

const DEFAULTS: Record<Outcome, string[]> = {
  success: ['Successfully'],
  negative: ['Non è interessato'],
};

export function getArchiveReasons(
  pipeline: PipelineType,
  stageKey: string,
  outcome: Outcome = 'negative'
): string[] {
  const key = `${pipeline}:${stageKey}`;
  return REASONS_BY_CONTEXT[outcome][key] ?? DEFAULTS[outcome];
}

export function isSuccessOnly(pipeline: PipelineType, stageKey: string): boolean {
  const key = `${pipeline}:${stageKey}`;
  const r = REASONS_BY_CONTEXT.success[key] ?? DEFAULTS.success;
  return r.length === 1 && r[0] === 'Successfully';
}
