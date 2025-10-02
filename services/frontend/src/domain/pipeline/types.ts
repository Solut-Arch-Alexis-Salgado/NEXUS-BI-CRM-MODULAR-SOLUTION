import type { PipelineType } from '../../types';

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

export const getUnifiedStageName = (
  config: UnifiedPipelineStageConfig,
  stageId: string,
): string => config.stages[stageId]?.name ?? stageId;
