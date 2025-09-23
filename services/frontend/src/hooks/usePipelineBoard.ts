import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { UseQueryResult } from '@tanstack/react-query';
import { Api } from '../lib';
import { PIPELINE_STAGES } from '../types';
import type { Lead, PipelineColumn, PipelineMetricSnapshot, PipelineSummary } from '../types';
import { useLeads } from './useLeads';

type LeadsQueryResult = ReturnType<typeof useLeads>;

export interface UsePipelineBoardResult extends LeadsQueryResult {
  columns: PipelineColumn[];
  summary: PipelineSummary | undefined;
  summaryQuery: UseQueryResult<PipelineSummary, unknown>;
  pipelineMetrics: PipelineMetricSnapshot[] | undefined;
  metricsQuery: UseQueryResult<PipelineMetricSnapshot[], unknown>;
  isLoading: boolean;
}

export const usePipelineBoard = (): UsePipelineBoardResult => {
  const leadsQuery = useLeads();
  const summaryQuery = useQuery<PipelineSummary>({
    queryKey: ['pipeline', 'summary'],
    queryFn: Api.getPipelineSummary,
  });
  const metricsQuery = useQuery<PipelineMetricSnapshot[]>({
    queryKey: ['pipeline', 'metrics'],
    queryFn: Api.getPipelineMetrics,
  });

  const columns = useMemo<PipelineColumn[]>(() => {
    const leads: Lead[] = leadsQuery.data ?? [];
    return PIPELINE_STAGES.map((stage) => {
      const stageLeads = leads.filter((lead) => lead.status === stage.status);
      const totalValue = stageLeads.reduce<number>((sum, lead) => sum + (lead.value ?? 0), 0);
      return {
        stage,
        leads: stageLeads,
        totalValue,
      } satisfies PipelineColumn;
    });
  }, [leadsQuery.data]);

  return {
    ...leadsQuery,
    columns,
    summary: summaryQuery.data,
    summaryQuery,
    pipelineMetrics: metricsQuery.data,
    metricsQuery,
    isLoading: leadsQuery.isPending,
  };
};
