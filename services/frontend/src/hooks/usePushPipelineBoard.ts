import { useMemo } from 'react';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import type { UseMutationResult, UseQueryResult } from '@tanstack/react-query';
import { Api } from '../lib';
import { PIPELINE_PUSH_STAGES, type Lead, type PipelineMetricSnapshot, type PipelineSummary } from '../types';
import type { SalesStageDefinition } from '../types';
import type { PipelineTransitionRequest, PipelineTransitionResponse } from '../lib';

type TransitionMutationType = UseMutationResult<
  PipelineTransitionResponse,
  unknown,
  PipelineTransitionRequest,
  unknown
>;

export interface PushPipelineColumn {
  stage: SalesStageDefinition;
  leads: Lead[];
  totalValue: number;
  query: UseQueryResult<Lead[], unknown>;
}

export interface UsePushPipelineBoardResult {
  columns: PushPipelineColumn[];
  leads: Lead[];
  summary?: PipelineSummary;
  pipelineMetrics?: PipelineMetricSnapshot[];
  summaryQuery: UseQueryResult<PipelineSummary, unknown>;
  metricsQuery: UseQueryResult<PipelineMetricSnapshot[], unknown>;
  isLoading: boolean;
  error: unknown;
  transitionMutation: TransitionMutationType;
  transitionLead: (
    params: { lead: Lead; toStage: string },
    options?: Parameters<TransitionMutationType['mutate']>[1],
  ) => void;
}

export const usePushPipelineBoard = (): UsePushPipelineBoardResult => {
  const queryClient = useQueryClient();
  const summaryQuery = useQuery<PipelineSummary>({
    queryKey: ['pipeline', 'summary', 'PUSH'],
    queryFn: async () => (await Api.getPipelineSummary('PUSH')) as PipelineSummary,
  });
  const metricsQuery = useQuery<PipelineMetricSnapshot[]>({
    queryKey: ['pipeline', 'metrics', 'PUSH'],
    queryFn: async () => (await Api.getPipelineMetrics('PUSH')) as PipelineMetricSnapshot[],
  });

  const stageQueries = useQueries({
    queries: PIPELINE_PUSH_STAGES.map((stage) => ({
      queryKey: ['pipeline', 'column', stage.status],
      queryFn: () => Api.getLeads({ stage: stage.status }),
      staleTime: 30_000,
    })),
  });

  const transitionMutation = useMutation<
    PipelineTransitionResponse,
    unknown,
    PipelineTransitionRequest
  >({
    mutationFn: (payload: PipelineTransitionRequest) => Api.transitionPipelineStage(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'summary', 'PUSH'] });
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'metrics', 'PUSH'] });
      queryClient.invalidateQueries({ queryKey: ['leads'] });
    },
  });

  const columns = useMemo<PushPipelineColumn[]>(() => {
    return PIPELINE_PUSH_STAGES.map((stage, index) => {
      const query = stageQueries[index];
      const leads = query?.data ?? [];
      const totalValue = leads.reduce<number>((sum, lead) => sum + (lead.value ?? 0), 0);
      return { stage, leads, totalValue, query } satisfies PushPipelineColumn;
    });
  }, [stageQueries]);

  const leads = useMemo<Lead[]>(() => columns.flatMap((column) => column.leads), [columns]);

  const transitionLead = (
    { lead, toStage }: { lead: Lead; toStage: string },
    options?: Parameters<typeof transitionMutation.mutate>[1],
  ) => {
    const payload: PipelineTransitionRequest = {
      contactId: lead.contactId,
      pipeline: 'PUSH',
      target: toStage,
    };

    const mutateOptions = options ?? ({} as Parameters<typeof transitionMutation.mutate>[1]);

    transitionMutation.mutate(payload, {
      ...mutateOptions,
      onSuccess: (data, variables, context) => {
        queryClient.invalidateQueries({ queryKey: ['pipeline', 'column', lead.status] });
        queryClient.invalidateQueries({ queryKey: ['pipeline', 'column', toStage] });
        mutateOptions.onSuccess?.(data, variables, context);
      },
    });
  };

  const isLoading =
    stageQueries.some((query) => query.isLoading) ||
    summaryQuery.isLoading ||
    metricsQuery.isLoading ||
    transitionMutation.isPending;

  const error =
    stageQueries.find((query) => query.error)?.error ??
    summaryQuery.error ??
    metricsQuery.error ??
    transitionMutation.error;

  return {
    columns,
    leads,
    summary: summaryQuery.data,
    pipelineMetrics: metricsQuery.data,
    summaryQuery,
    metricsQuery,
    isLoading,
    error,
    transitionMutation,
    transitionLead,
  };
};
