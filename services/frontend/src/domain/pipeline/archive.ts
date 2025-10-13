import type { PipelineType } from './types';

export type Outcome = 'success' | 'negative';

const SUCCESS_REASON = 'Successfully' as const;
const FALLBACK_REASON = 'Altro' as const;
const DEFAULT_NEGATIVE = [FALLBACK_REASON] as const;

const SUCCESS_ONLY_CONTEXTS = new Set<string>(['PULL:EVASO', 'PUSH:ATTIVO']);

const PUSH_NEGATIVE_REASONS = [
  'Non è interessato',
  'Budget insufficiente',
  'Timing non appropriato',
  'Prodotto non compatibile',
] as const;

const PUSH_NEGOTIATION_REASONS = [
  'Prezzo non accettato',
  'Tempi di consegna',
  'Ha scelto un competitor',
  'Condizioni contrattuali',
  'Priorità cambiate',
  'Non interessato',
] as const;

const PULL_NON_EVASO_REASONS = [
  'Non evaso: cliente assente',
  'Indirizzo errato',
  'Rimandato',
  'Altro',
] as const;

const PULL_IN_PROGRESS_REASONS = [
  'In lavorazione: non pronto',
  'Richiesta modifica',
  'Problema stock',
  'Altro',
] as const;

const NEGATIVE_REASONS_BY_CONTEXT: Record<string, readonly string[]> = {
  'PUSH:NUOVI': PUSH_NEGATIVE_REASONS,
  'PUSH:NUOVI_LEAD': PUSH_NEGATIVE_REASONS,
  'PUSH:QUALIFICATI': PUSH_NEGATIVE_REASONS,
  'PUSH:PROPOSTA': PUSH_NEGATIVE_REASONS,
  'PUSH:NEGOZIAZIONE': PUSH_NEGOTIATION_REASONS,
  'PULL:NON_EVASO': PULL_NON_EVASO_REASONS,
  'PULL:IN_LAVORAZIONE': PULL_IN_PROGRESS_REASONS,
};

export function getArchiveReasons(
  pipeline: PipelineType,
  stageKey: string,
  outcome: Outcome = 'negative',
): string[] {
  if (outcome === 'success') {
    return [SUCCESS_REASON];
  }

  const key = `${pipeline}:${stageKey}`;
  const reasons = NEGATIVE_REASONS_BY_CONTEXT[key];
  if (reasons && reasons.length > 0) {
    return [...reasons];
  }

  return [...DEFAULT_NEGATIVE];
}

export function isSuccessOnly(pipeline: PipelineType, stageKey: string): boolean {
  return SUCCESS_ONLY_CONTEXTS.has(`${pipeline}:${stageKey}`);
}

export function hasSuccessOnly(pipeline: PipelineType): boolean {
  const prefix = `${pipeline}:`;
  for (const context of SUCCESS_ONLY_CONTEXTS) {
    if (context.startsWith(prefix)) {
      return true;
    }
  }
  return false;
}

type Assert<Condition extends true> = Condition;
type EnsureNoUndefined<T> = Extract<T, undefined> extends never ? true : false;

type _testGetArchiveReasons = Assert<EnsureNoUndefined<ReturnType<typeof getArchiveReasons>>>;
type _testIsSuccessOnly = Assert<EnsureNoUndefined<ReturnType<typeof isSuccessOnly>>>;
type _testHasSuccessOnly = Assert<EnsureNoUndefined<ReturnType<typeof hasSuccessOnly>>>;
