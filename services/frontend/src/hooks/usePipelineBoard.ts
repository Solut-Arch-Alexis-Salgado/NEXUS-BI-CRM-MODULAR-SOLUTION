import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Api } from '../lib';
import { PIPELINE_STAGES, PipelineColumn } from '../types';
import { useLeads } from './useLeads';

export const usePipelineBoard = () => {
  const leadsQuery = useLeads();
  const summaryQuery = useQuery({
    queryKey: ['pipeline', 'summary'],
    queryFn: Api.getPipelineSummary,
  });
  const metricsQuery = useQuery({
    queryKey: ['pipeline', 'metrics'],
    queryFn: Api.getPipelineMetrics,
  });

  const columns = useMemo<PipelineColumn[]>(() => {
    const leads = leadsQuery.data ?? [];
    return PIPELINE_STAGES.map((stage) => {
      const stageLeads = leads.filter((lead) => lead.status === stage.status);
      const totalValue = stageLeads.reduce((sum, lead) => sum + (lead.value ?? 0), 0);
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
  };
};
