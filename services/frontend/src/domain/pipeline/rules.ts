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

// ANCHOR: RULES_ALIASES_BEGIN
// Legacy FE ↔ Canonical BE aliases (bidirezionali)
export const STAGE_ALIASES: Record<'PUSH'|'PULL', Record<string,string>> = {
  PUSH: {
    // FE -> BE
    NUOVI: 'NUOVI_LEAD',
    ATTIVO: 'WON',
    PERSO: 'LOST',
    // BE -> FE
    NUOVI_LEAD: 'NUOVI',
    WON: 'ATTIVO',
    LOST: 'PERSO',
  },
  PULL: {
    // FE -> BE (se BE usa IN_ATTESA/CHIUSO)
    NUOVO_ORDINE: 'IN_ATTESA',
    EVASO: 'CHIUSO',
    NON_EVASO: 'IN_LAVORAZIONE',
    // BE -> FE
    IN_ATTESA: 'NUOVO_ORDINE',
    CHIUSO: 'EVASO',
    IN_LAVORAZIONE: 'IN_LAVORAZIONE',
  }
};

export function normalizeStageToBE(pipeline: 'PUSH'|'PULL', stage: string): string {
  return STAGE_ALIASES[pipeline][stage] ?? stage;
}
export function normalizeStageToFE(pipeline: 'PUSH'|'PULL', stage: string): string {
  // quando mostriamo in UI, convertiamo il canonical BE nel label FE
  return STAGE_ALIASES[pipeline][stage] ?? stage;
}
// ANCHOR: RULES_ALIASES_END

// ANCHOR: RULES_RUNTIME_FETCH_BEGIN
// Backend-first rules (cached). Fallback: PIPELINE_RULES static.
let _runtimeRules: Record<'PUSH'|'PULL', Record<string, string[]>> | null = null;

export async function loadPipelineRulesFromBackend(apiBase = import.meta.env.VITE_API_URL ?? '/'): Promise<void> {
  try {
    const res = await fetch(`${apiBase.replace(/\/$/,'')}/pipeline/rules`);
    if (!res.ok) return;
    const json = await res.json();

    // compat: tenta due shape possibili
    const advance = json.advanceReasons ?? json.PUSH?.advanceReasons ?? {};
    const allowed = json.allowedTransitions ?? json.PUSH?.allowedTransitions ?? {};

    // costruiamo una struttura unificata PUSH/PULL normalizzata in FE-labels
    const result: Record<'PUSH'|'PULL', Record<string, string[]>> = { PUSH: {}, PULL: {} };

    (['PUSH','PULL'] as const).forEach(pipe => {
      const src = (json[pipe]?.allowedTransitions ?? allowed[pipe] ?? allowed) || {};
      for (const [from, tos] of Object.entries(src)) {
        const fromFE = normalizeStageToFE(pipe, from);
        result[pipe][fromFE] = (tos as string[]).map(to => normalizeStageToFE(pipe, to));
      }
    });

    // opzionale: motivazioni se servono in UI (esponi con un export)
    (globalThis as any).__PIPELINE_ADVANCE_REASONS__ = advance;
    _runtimeRules = result;
  } catch {
    /* fallback silent */
  }
}

export function getPipelineRules(): Record<'PUSH'|'PULL', Record<string, string[]>> {
  return _runtimeRules ?? PIPELINE_RULES; // fallback allo statico esistente
}

export function canTransition(pipeline: 'PUSH'|'PULL', from: string, to: string): boolean {
  const rules = getPipelineRules();
  return rules[pipeline]?.[from]?.includes(to) ?? false;
}
// ANCHOR: RULES_RUNTIME_FETCH_END

export const getAllowedTransitions = (
  pipelineType: UnifiedPipelineStage['pipelineType'],
  stageId: string,
): string[] => getPipelineRules()[pipelineType]?.[stageId] ?? [];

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
