import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { UseMutationResult, UseQueryResult } from '@tanstack/react-query';
import { Api } from '../lib';
import { PIPELINE_STAGES } from '../types';
import type { Lead, LeadStatus, PipelineColumn, PipelineMetricSnapshot, PipelineSummary } from '../types';
import { useLeads } from './useLeads';

type LeadsQueryResult = ReturnType<typeof useLeads>;

export type UsePipelineBoardResult = Omit<LeadsQueryResult, 'isLoading'> & {
  isLoading: boolean;
  columns: PipelineColumn[];
  summary: PipelineSummary | undefined;
  summaryQuery: UseQueryResult<PipelineSummary, unknown>;
  pipelineMetrics: PipelineMetricSnapshot[] | undefined;
  metricsQuery: UseQueryResult<PipelineMetricSnapshot[], unknown>;
  onLeadMove: (leadId: string, newStatus: LeadStatus) => void;
  moveMutation: UseMutationResult<Lead, unknown, { leadId: string; stage: LeadStatus }, unknown>;
};

export const usePipelineBoard = (): UsePipelineBoardResult => {
  const leadsQuery = useLeads();
  const queryClient = useQueryClient();
  const summaryQuery = useQuery<PipelineSummary>({
    queryKey: ['pipeline', 'summary'],
    queryFn: () => Api.getPipelineSummary(),
  });
  const metricsQuery = useQuery<PipelineMetricSnapshot[]>({
    queryKey: ['pipeline', 'metrics'],
    queryFn: () => Api.getPipelineMetrics(),
  });

  const moveMutation = useMutation({
    mutationFn: ({ leadId, stage }: { leadId: string; stage: LeadStatus }) => Api.updateLeadStage(leadId, stage),
    onSuccess: (updatedLead) => {
      queryClient.setQueryData<Lead[] | undefined>(['leads'], (current) =>
        current ? current.map((lead) => (lead.id === updatedLead.id ? updatedLead : lead)) : current,
      );
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'summary'] });
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'metrics'] });
    },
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

  const onLeadMove = (leadId: string, newStatus: LeadStatus) => {
    moveMutation.mutate({ leadId, stage: newStatus });
  };

  const isLoading =
    leadsQuery.isLoading || summaryQuery.isLoading || metricsQuery.isLoading || moveMutation.isPending;

  return {
    ...leadsQuery,
    isLoading,
    columns,
    summary: summaryQuery.data,
    summaryQuery,
    pipelineMetrics: metricsQuery.data,
    metricsQuery,
    onLeadMove,
    moveMutation,
  };
};
