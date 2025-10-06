import type { SalesStageDefinition } from '../../types';
import type { UnifiedPipelineStage, UnifiedPipelineStageConfig } from './types';

const computeAllowedTransitions = (order: string[], stageId: string): string[] =>
  order.filter((candidate) => candidate !== stageId);

export const buildPushStageConfig = (
  stages: SalesStageDefinition[],
): UnifiedPipelineStageConfig => {
  const order = stages.map((stage) => stage.status);

  const stageMap = stages.reduce<Record<string, UnifiedPipelineStage>>((accumulator, stage) => {
    accumulator[stage.status] = {
      id: stage.status,
      name: stage.label,
      pipelineType: 'PUSH',
      allowedTransitions: computeAllowedTransitions(order, stage.status),
    } satisfies UnifiedPipelineStage;
    return accumulator;
  }, {});

  return {
    pipelineType: 'PUSH',
    order,
    stages: stageMap,
  } satisfies UnifiedPipelineStageConfig;
};
