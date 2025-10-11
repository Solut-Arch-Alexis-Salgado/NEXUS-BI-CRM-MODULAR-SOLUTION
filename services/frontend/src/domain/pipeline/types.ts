import type { ClientType } from '../../types';
export type { PipelineType } from '../../types';

export type StageId = string;

export interface UnifiedPipelineStage {
  id: StageId;
  name: string;
  pipelineType: 'PUSH' | 'PULL';
  allowedTransitions: StageId[];
}

export interface UnifiedPipelineStageMap {
  byId: Record<StageId, UnifiedPipelineStage>;
  order: StageId[];
}

export interface UnifiedPipelineStageConfig {
  pipelineType: UnifiedPipelineStage['pipelineType'];
  order: StageId[];
  stages: Record<StageId, UnifiedPipelineStage>;
}

export interface PipelineTransitionExtras {
  reason?: string;
  note?: string;
  clientType?: ClientType;
}
