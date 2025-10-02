import type { PipelineType, PullPipelineColumn, SalesStageDefinition } from '../../types';

export interface UnifiedPipelineStage {
  id: string;
  name: string;
  pipelineType: PipelineType;
  allowedTransitions: string[];
}

export interface UnifiedPipelineStageConfig {
  pipelineType: PipelineType;
  order: string[];
  stages: Record<string, UnifiedPipelineStage>;
}

const buildAllowedTransitions = (stageIds: string[]): Record<string, string[]> => {
  const transitions: Record<string, string[]> = {};
  stageIds.forEach((stageId) => {
    transitions[stageId] = stageIds.filter((candidate) => candidate !== stageId);
  });
  return transitions;
};

const buildConfig = (
  pipelineType: PipelineType,
  stageEntries: { id: string; name: string }[],
): UnifiedPipelineStageConfig => {
  const order = stageEntries.map((entry) => entry.id);
  const allowed = buildAllowedTransitions(order);
  const stages = stageEntries.reduce<Record<string, UnifiedPipelineStage>>((accumulator, entry) => {
    accumulator[entry.id] = {
      id: entry.id,
      name: entry.name,
      pipelineType,
      allowedTransitions: allowed[entry.id] ?? [],
    } satisfies UnifiedPipelineStage;
    return accumulator;
  }, {});

  return {
    pipelineType,
    order,
    stages,
  } satisfies UnifiedPipelineStageConfig;
};

export const buildPushStageConfig = (
  stages: SalesStageDefinition[],
): UnifiedPipelineStageConfig =>
  buildConfig(
    'PUSH',
    stages.map((stage) => ({ id: stage.status, name: stage.label })),
  );

export const buildPullStageConfig = (
  columns: PullPipelineColumn[],
): UnifiedPipelineStageConfig =>
  buildConfig(
    'PULL',
    columns.map((column) => ({ id: column.status, name: column.label })),
  );

export const getUnifiedStageName = (
  config: UnifiedPipelineStageConfig,
  stageId: string,
): string => config.stages[stageId]?.name ?? stageId;
