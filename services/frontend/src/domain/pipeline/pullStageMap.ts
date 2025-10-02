import type { PullPipelineColumn } from '../../types';
import type { UnifiedPipelineStage, UnifiedPipelineStageConfig } from './types';

const computeAllowedTransitions = (order: string[], stageId: string): string[] =>
  order.filter((candidate) => candidate !== stageId);

export const buildPullStageConfig = (
  columns: PullPipelineColumn[],
): UnifiedPipelineStageConfig => {
  const order = columns.map((column) => column.status);

  const stageMap = columns.reduce<Record<string, UnifiedPipelineStage>>((accumulator, column) => {
    accumulator[column.status] = {
      id: column.status,
      name: column.label,
      pipelineType: 'PULL',
      allowedTransitions: computeAllowedTransitions(order, column.status),
    } satisfies UnifiedPipelineStage;
    return accumulator;
  }, {});

  return {
    pipelineType: 'PULL',
    order,
    stages: stageMap,
  } satisfies UnifiedPipelineStageConfig;
};
