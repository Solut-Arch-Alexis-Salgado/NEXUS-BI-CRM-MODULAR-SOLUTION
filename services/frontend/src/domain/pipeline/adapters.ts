import { PIPELINE_PULL_COLUMNS, PIPELINE_PUSH_STAGES, type LeadStatus, type PullPipelineStatus } from '../../types';
import type { UnifiedPipelineStage, UnifiedPipelineStageMap } from './types';

const isPermissionsBypassEnabled = (): boolean => {
  const raw = import.meta.env?.VITE_PERMISSIONS_BYPASS;
  if (typeof raw !== 'string') {
    return false;
  }
  const normalized = raw.trim().toLowerCase();
  return normalized === 'true' || normalized === '1' || normalized === 'yes';
};

const PUSH_ALLOWED_TRANSITIONS: Record<LeadStatus, LeadStatus[]> = {
  NUOVI: ['QUALIFICATI'],
  QUALIFICATI: ['NUOVI', 'PROPOSTA'],
  PROPOSTA: ['QUALIFICATI', 'NEGOZIAZIONE', 'PERSO'],
  NEGOZIAZIONE: ['PROPOSTA', 'CONFERMA', 'PERSO'],
  CONFERMA: ['NEGOZIAZIONE', 'ATTIVO', 'PERSO'],
  ATTIVO: ['CONFERMA', 'PERSO'],
  PERSO: ['QUALIFICATI', 'PROPOSTA'],
};

const PULL_ALLOWED_TRANSITIONS: Record<PullPipelineStatus, PullPipelineStatus[]> = {
  NUOVO_ORDINE: ['IN_LAVORAZIONE', 'NON_EVASO'],
  IN_LAVORAZIONE: ['NUOVO_ORDINE', 'EVASO', 'NON_EVASO'],
  EVASO: ['IN_LAVORAZIONE'],
  NON_EVASO: ['IN_LAVORAZIONE'],
};

const buildStageMap = <TStage extends { status: string; label: string }>(
  stages: readonly TStage[],
  pipelineType: UnifiedPipelineStage['pipelineType'],
  allowedTransitionsMap: Record<string, string[]>,
): UnifiedPipelineStageMap => {
  const isBypassLoggingEnabled = isPermissionsBypassEnabled();
  return stages.reduce<UnifiedPipelineStageMap>(
    (acc, stage) => {
      const allowedTransitions = (allowedTransitionsMap[stage.status] ?? []).filter((candidate) =>
        stages.some((entry) => entry.status === candidate),
      );
      const logPayload = {
        pipelineType,
        stageId: stage.status,
        allowed: allowedTransitions,
      };
      if (import.meta.env.DEV) {
        console.debug('allowedTransitions', logPayload);
      } else if (isBypassLoggingEnabled) {
        console.debug('allowedTransitions', logPayload);
      }
      const unifiedStage: UnifiedPipelineStage = {
        id: stage.status,
        name: stage.label,
        pipelineType,
        allowedTransitions,
      };
      acc.byId[unifiedStage.id] = unifiedStage;
      acc.order.push(unifiedStage.id);
      return acc;
    },
    { byId: {}, order: [] },
  );
};

export const PUSH_STAGE_MAP: UnifiedPipelineStageMap = buildStageMap(
  PIPELINE_PUSH_STAGES,
  'PUSH',
  PUSH_ALLOWED_TRANSITIONS,
);

export const PULL_STAGE_MAP: UnifiedPipelineStageMap = buildStageMap(
  PIPELINE_PULL_COLUMNS,
  'PULL',
  PULL_ALLOWED_TRANSITIONS,
);

export const ALL_STAGE_MAP: UnifiedPipelineStageMap = {
  byId: { ...PUSH_STAGE_MAP.byId, ...PULL_STAGE_MAP.byId },
  order: [...PUSH_STAGE_MAP.order, ...PULL_STAGE_MAP.order],
};

export const getUnifiedStage = (stageId: string): UnifiedPipelineStage | undefined => ALL_STAGE_MAP.byId[stageId];
