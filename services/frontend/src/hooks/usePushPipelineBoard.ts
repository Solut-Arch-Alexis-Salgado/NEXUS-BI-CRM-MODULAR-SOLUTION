import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { UseQueryResult } from '@tanstack/react-query';
import { Api } from '../lib';
import { PIPELINE_PUSH_STAGES } from '../types';
import type { Lead, PipelineColumn, PipelineMetricSnapshot, PipelineSummary } from '../types';
import { useLeads } from './useLeads';

type LeadsQueryResult = ReturnType<typeof useLeads>;

export type UsePipelineBoardResult = Omit<LeadsQueryResult, 'isLoading'> & {
  isLoading: boolean;
  columns: PipelineColumn[];
  summary: PipelineSummary | undefined;
  summaryQuery: UseQueryResult<PipelineSummary, unknown>;
  pipelineMetrics: PipelineMetricSnapshot[] | undefined;
  metricsQuery: UseQueryResult<PipelineMetricSnapshot[], unknown>;
};

export const usePushPipelineBoard = (): UsePipelineBoardResult => {
  const leadsQuery = useLeads();
  const summaryQuery = useQuery<PipelineSummary>({
    queryKey: ['pipeline', 'summary', 'PUSH'],
    queryFn: async () => (await Api.getPipelineSummary('PUSH')) as PipelineSummary,
  });
  const metricsQuery = useQuery<PipelineMetricSnapshot[]>({
    queryKey: ['pipeline', 'metrics', 'PUSH'],
    queryFn: async () => (await Api.getPipelineMetrics('PUSH')) as PipelineMetricSnapshot[],
  });

  const columns = useMemo<PipelineColumn[]>(() => {
    const leads: Lead[] = leadsQuery.data ?? [];
    return PIPELINE_PUSH_STAGES.map((stage) => {
      const stageLeads = leads.filter((lead) => lead.status === stage.status);
      const totalValue = stageLeads.reduce<number>((sum, lead) => sum + (lead.value ?? 0), 0);
      return {
        stage,
        leads: stageLeads,
        totalValue,
      } satisfies PipelineColumn;
    });
  }, [leadsQuery.data]);

  const isLoading = leadsQuery.isLoading || summaryQuery.isLoading || metricsQuery.isLoading;

  return {
    ...leadsQuery,
    isLoading,
    columns,
    summary: summaryQuery.data,
    summaryQuery,
    pipelineMetrics: metricsQuery.data,
    metricsQuery,
  };
};
