import {
  PIPELINE_PULL_COLUMNS,
  PIPELINE_PUSH_STAGES,
  type LeadStatus,
  type PullPipelineStatus,
} from '../types';

const PUSH_STAGE_LABELS = PIPELINE_PUSH_STAGES.reduce<Record<LeadStatus, string>>((acc, stage) => {
  acc[stage.status] = stage.label;
  return acc;
}, {} as Record<LeadStatus, string>);

const PULL_STAGE_LABELS = PIPELINE_PULL_COLUMNS.reduce<Record<PullPipelineStatus, string>>((acc, column) => {
  acc[column.status] = column.label;
  return acc;
}, {} as Record<PullPipelineStatus, string>);

export const stageCodeToLabel = (stage?: string | null) => {
  if (!stage) {
    return '—';
  }
  if (stage in PUSH_STAGE_LABELS) {
    return PUSH_STAGE_LABELS[stage as LeadStatus];
  }
  if (stage in PULL_STAGE_LABELS) {
    return PULL_STAGE_LABELS[stage as PullPipelineStatus];
  }
  return stage.replaceAll('_', ' ');
};
