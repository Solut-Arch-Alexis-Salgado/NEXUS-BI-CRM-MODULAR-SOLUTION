import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { UseMutationResult, UseQueryResult } from '@tanstack/react-query';
import { Api } from '../lib';
import { PIPELINE_PUSH_STAGES } from '../types';
import type {
  Lead,
  LeadStatus,
  PipelineColumn,
  PipelineMetricSnapshot,
  PipelineSummary,
  PullPipelineItem,
} from '../types';
import { useLeads } from './useLeads';
import { useAuth } from '../context/AuthContext';

type LeadsQueryResult = ReturnType<typeof useLeads>;

export type UsePipelineBoardResult = Omit<LeadsQueryResult, 'isLoading'> & {
  isLoading: boolean;
  columns: PipelineColumn[];
  summary: PipelineSummary | undefined;
  summaryQuery: UseQueryResult<PipelineSummary, unknown>;
  pipelineMetrics: PipelineMetricSnapshot[] | undefined;
  metricsQuery: UseQueryResult<PipelineMetricSnapshot[], unknown>;
  onLeadMove: (leadId: string, newStatus: LeadStatus) => void;
  moveMutation: UseMutationResult<
    Lead,
    unknown,
    { leadId: string; stage: LeadStatus; previousStage?: LeadStatus },
    unknown
  >;
  promoteMutation: UseMutationResult<{ lead: Lead; item: PullPipelineItem }, unknown, { leadId: string }, unknown>;
  onPromoteLead: (leadId: string) => Promise<{ lead: Lead; item: PullPipelineItem }>;
};

export const usePushPipelineBoard = (): UsePipelineBoardResult => {
  const leadsQuery = useLeads();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const actorName = user ? `${user.firstName} ${user.lastName}` : 'Operatore CRM';
  const summaryQuery = useQuery<PipelineSummary>({
    queryKey: ['pipeline', 'summary', 'PUSH'],
    queryFn: async () => (await Api.getPipelineSummary('PUSH')) as PipelineSummary,
  });
  const metricsQuery = useQuery<PipelineMetricSnapshot[]>({
    queryKey: ['pipeline', 'metrics', 'PUSH'],
    queryFn: async () => (await Api.getPipelineMetrics('PUSH')) as PipelineMetricSnapshot[],
  });

  const moveMutation = useMutation<
    Lead,
    unknown,
    { leadId: string; stage: LeadStatus; previousStage?: LeadStatus }
  >({
    mutationFn: ({ leadId, stage }: { leadId: string; stage: LeadStatus }) =>
      Api.updateLeadStage(leadId, stage),
    onSuccess: (updatedLead, variables) => {
      queryClient.setQueryData<Lead[] | undefined>(['leads'], (current) =>
        current ? current.map((lead) => (lead.id === updatedLead.id ? updatedLead : lead)) : current,
      );
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'summary', 'PUSH'] });
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'metrics', 'PUSH'] });
      void Api.postJournalEvent({
        contactId: updatedLead.contactId,
        pipeline: 'PUSH',
        kind: 'STAGE_CHANGE',
        performedAt: new Date().toISOString(),
        actor: actorName,
        fromStage: variables?.previousStage,
        toStage: variables?.stage ?? updatedLead.status,
      }).catch(() => undefined);
    },
  });

  const promoteMutation = useMutation({
    mutationFn: ({ leadId }: { leadId: string }) => Api.promoteLead({ leadId }),
    onSuccess: ({ lead: updatedLead }) => {
      queryClient.setQueryData<Lead[] | undefined>(['leads'], (current) =>
        current ? current.map((lead) => (lead.id === updatedLead.id ? updatedLead : lead)) : current,
      );
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'summary', 'PUSH'] });
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'metrics', 'PUSH'] });
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'items', 'PULL'] });
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'summary', 'PULL'] });
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'metrics', 'PULL'] });
    },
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

  const onLeadMove = (leadId: string, newStatus: LeadStatus) => {
    const previousStage = leadsQuery.data?.find((lead) => lead.id === leadId)?.status;
    moveMutation.mutate({ leadId, stage: newStatus, previousStage });
  };

  const onPromoteLead = async (leadId: string) => promoteMutation.mutateAsync({ leadId });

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
    promoteMutation,
    onPromoteLead,
  };
};
