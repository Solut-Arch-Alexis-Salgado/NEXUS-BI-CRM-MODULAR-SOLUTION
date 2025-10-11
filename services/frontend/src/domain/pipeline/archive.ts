import type { PipelineType } from '../pipeline/types';

type Outcome = 'success' | 'negative';

/**
 * Mappa per contesto: ragioni di archiviazione diverse a seconda dell’OUTCOME.
 * - success  = esiti positivi (Won / Evaso)
 * - negative = esiti negativi (Lost) o abbandono da stadi intermedi
 */
const REASONS_BY_CONTEXT: Record<Outcome, Record<string, string[]>> = {
  success: {
    // PULL
    'PULL:EVASO': ['Successfully'],
    // PUSH (eventuali success in futuro; attualmente l’unico success esplicito è Attivo → “Archivia – Successfully”)
    'PUSH:ATTIVO': ['Successfully'],
  },

  negative: {
    // PULL intermedio (es.: NON_EVASO)
    'PULL:NON_EVASO': [
      'Non è interessato',
      'Budget insufficiente',
      'Timing non appropriato',
      'Prodotto non compatibile',
    ],

    // PUSH: stadi intermedi con motivazioni di perdita
    'PUSH:NUOVI': ['Not Qualified'],
    'PUSH:QUALIFICATI': [
      'Non è interessato',
      'Non conosce il Brand',
      'Esclusiva concorrente',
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

    // ✅ REQUISITO NUOVO: Negoziazione → Lost deve avere ragioni di perdita,
    //   NON quelle di “Won”.
    'PUSH:NEGOZIAZIONE': [
      'Mancato accordo termini',
      'Esclusiva concorrente',
      'Budget insufficiente',
      'Timing non appropriato',
      'Prodotto non compatibile',
      'Decision maker non convinto',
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

/** vero solo quando il contesto è “success” con unica opzione */
export function isSuccessOnly(pipeline: PipelineType, stageKey: string): boolean {
  const r = getArchiveReasons(pipeline, stageKey, 'success');
  return r.length === 1 && r[0] === 'Successfully';
}
