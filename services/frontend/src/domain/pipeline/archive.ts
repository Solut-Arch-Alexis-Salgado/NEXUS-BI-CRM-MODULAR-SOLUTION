import type { PipelineType } from '../../types';

export const ARCHIVE_REASON_MAP: Record<string, string[]> = {
  // PULL
  'PULL:EVASO': ['Successfully'],
  'PULL:NON_EVASO': [
    'Non è interessato',
    'Budget insufficiente',
    'Timing non appropriato',
    'Prodotto non compatibile',
  ],

  // PUSH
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
  'PUSH:NEGOZIAZIONE': [
    'Non è interessato',
    'Budget insufficiente',
    'Timing non appropriato',
    'Prodotto non compatibile',
  ],
  'PUSH:ATTIVO': ['Successfully'],

  DEFAULT: ['Non è interessato'],
};

export function getArchiveReasons(pipeline: PipelineType, stageKey: string): string[] {
  const key = `${pipeline}:${stageKey}`;
  return ARCHIVE_REASON_MAP[key] ?? ARCHIVE_REASON_MAP.DEFAULT;
}

export function isSuccessOnly(pipeline: PipelineType, stageKey: string): boolean {
  const r = getArchiveReasons(pipeline, stageKey);
  return r.length === 1 && r[0] === 'Successfully';
}
