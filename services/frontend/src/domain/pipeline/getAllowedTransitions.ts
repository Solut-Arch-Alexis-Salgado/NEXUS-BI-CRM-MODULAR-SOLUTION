import type { UnifiedPipelineStageConfig } from './types';

export const getAllowedTransitions = (
  config: UnifiedPipelineStageConfig,
  stageId: string,
): string[] => config.stages[stageId]?.allowedTransitions ?? [];
