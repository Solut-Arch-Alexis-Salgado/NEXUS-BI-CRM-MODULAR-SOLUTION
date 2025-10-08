import { useMemo } from 'react';
import { message } from 'antd';
import { isAxiosError } from 'axios';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import type { QueryKey, UseMutationResult, UseQueryResult } from '@tanstack/react-query';
import { Api } from '../lib';
import { PIPELINE_PUSH_STAGES, type Lead, type PipelineMetricSnapshot, type PipelineSummary } from '../types';
import type { SalesStageDefinition } from '../types';
import type { PipelineTransitionRequest, PipelineTransitionResponse } from '../lib';

const REVALIDATION_OPTIONS = {
  refetchOnWindowFocus: true,
  refetchOnReconnect: true,
  refetchInterval: 60_000,
  refetchIntervalInBackground: true,
} as const;

const buildColumnKey = (stage: string) => ['pipeline', 'column', stage] as const;

type PushTransitionVariables = PipelineTransitionRequest & {
  fromStage: Lead['status'];
  leadSnapshot: Lead;
};

type PushTransitionContext = {
  sourceKey: QueryKey;
  targetKey: QueryKey;
  sourceStage: string;
  targetStage: string;
  previousSource?: Lead[];
  previousTarget?: Lead[];
  previousAllLeads?: Lead[];
};

type TransitionMutationType = UseMutationResult<
  PipelineTransitionResponse,
  unknown,
  PushTransitionVariables,
  PushTransitionContext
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
    ...REVALIDATION_OPTIONS,
  });
  const metricsQuery = useQuery<PipelineMetricSnapshot[]>({
    queryKey: ['pipeline', 'metrics', 'PUSH'],
    queryFn: async () => (await Api.getPipelineMetrics('PUSH')) as PipelineMetricSnapshot[],
    ...REVALIDATION_OPTIONS,
  });

  const stageQueries = useQueries({
    queries: PIPELINE_PUSH_STAGES.map((stage) => ({
      queryKey: ['pipeline', 'column', stage.status],
      queryFn: () => Api.getLeadsByStage(stage.status),
      staleTime: 30_000,
      ...REVALIDATION_OPTIONS,
    })),
  });

  const transitionMutation = useMutation<
    PipelineTransitionResponse,
    unknown,
    PushTransitionVariables,
    PushTransitionContext
  >({
    mutationFn: ({ leadSnapshot: _lead, fromStage: _fromStage, ...payload }) =>
      Api.transitionPipelineStage(payload),
    onMutate: async (variables) => {
      const sourceStage = variables.fromStage;
      const targetStage = variables.target;
      const sourceKey = buildColumnKey(sourceStage);
      const targetKey = buildColumnKey(targetStage);

      await Promise.all([
        queryClient.cancelQueries({ queryKey: sourceKey }),
        queryClient.cancelQueries({ queryKey: targetKey }),
        queryClient.cancelQueries({ queryKey: ['pipeline', 'summary', 'PUSH'] }),
        queryClient.cancelQueries({ queryKey: ['pipeline', 'metrics', 'PUSH'] }),
        queryClient.cancelQueries({ queryKey: ['leads'] }),
      ]);

      const previousSource = queryClient.getQueryData<Lead[]>(sourceKey);
      const previousTarget = queryClient.getQueryData<Lead[]>(targetKey);
      const previousAllLeads = queryClient.getQueryData<Lead[]>(['leads']);

      const optimisticLead: Lead = {
        ...variables.leadSnapshot,
        status: targetStage as Lead['status'],
        stage: targetStage as Lead['status'],
        updatedAt: new Date().toISOString(),
      };

      queryClient.setQueryData<Lead[]>(sourceKey, (current) =>
        (current ?? []).filter((lead) => lead.id !== variables.leadSnapshot.id),
      );
      queryClient.setQueryData<Lead[]>(targetKey, (current) => {
        const base = current ?? [];
        const filtered = base.filter((lead) => lead.id !== variables.leadSnapshot.id);
        return [...filtered, optimisticLead];
      });
      queryClient.setQueryData<Lead[]>(['leads'], (current) => {
        if (!current) {
          return current;
        }
        const filtered = current.filter((lead) => lead.id !== variables.leadSnapshot.id);
        return [...filtered, optimisticLead];
      });

      return {
        sourceKey,
        targetKey,
        sourceStage,
        targetStage,
        previousSource,
        previousTarget,
        previousAllLeads,
      } satisfies PushTransitionContext;
    },
    onError: (_error, _variables, context) => {
      if (isAxiosError(_error)) {
        const status = _error.response?.status;
        const detail = (_error.response?.data as { detail?: string } | undefined)?.detail;
        if (status === 409) {
          message.error(
            'Transizione bloccata: il contatto risulta in un\'altra pipeline o stage. Apri contatto per allineare.',
          );
        } else if (status === 404) {
          // silently ignore legacy 404 according to docs.
        } else if (detail) {
          message.error(detail);
        }
      }
      if (!context) {
        return;
      }
      if (context.previousSource) {
        queryClient.setQueryData<Lead[]>(context.sourceKey, context.previousSource);
      }
      if (context.previousTarget) {
        queryClient.setQueryData<Lead[]>(context.targetKey, context.previousTarget);
      }
      if (context.previousAllLeads) {
        queryClient.setQueryData<Lead[]>(['leads'], context.previousAllLeads);
      }
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'summary', 'PUSH'] });
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'metrics', 'PUSH'] });
      queryClient.invalidateQueries({ queryKey: ['contacts'] });
      queryClient.invalidateQueries({ queryKey: buildColumnKey(variables.fromStage) });
      queryClient.invalidateQueries({ queryKey: buildColumnKey(variables.target) });
    },
    onSettled: () => {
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
    const payload: PushTransitionVariables = {
      contactId: lead.contactId,
      pipeline: 'PUSH',
      target: toStage,
      fromStage: lead.status,
      leadSnapshot: lead,
    };

    transitionMutation.mutate(payload, options);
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
