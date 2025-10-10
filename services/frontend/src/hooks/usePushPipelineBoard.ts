import { useEffect, useMemo, useRef } from 'react';
import { message } from 'antd';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import type { QueryKey, UseMutationResult, UseQueryResult } from '@tanstack/react-query';
import { Api, isRetryablePipelineError } from '../lib';
import { PIPELINE_PUSH_STAGES, type Lead, type PipelineMetricSnapshot, type PipelineSummary } from '../types';
import type { SalesStageDefinition } from '../types';
import type { PipelineTransitionRequest, PipelineTransitionResponse } from '../lib';
import type { PipelineTransitionExtras } from '../domain/pipeline/types';

const REVALIDATION_OPTIONS = {
  refetchOnWindowFocus: true,
  refetchOnReconnect: true,
  refetchInterval: 60_000,
  refetchIntervalInBackground: true,
} as const;

const buildColumnKey = (stage: string) => ['pipeline', 'column', stage] as const;

const RETRY_DELAY_MS = 2_000;
const MAX_RETRY_ATTEMPTS = 1;

type PushTransitionVariables = PipelineTransitionRequest & {
  fromStage: Lead['status'];
  leadSnapshot: Lead;
  retryAttempt?: number;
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
    params: { lead: Lead; toStage: string; extras?: PipelineTransitionExtras },
    options?: Parameters<TransitionMutationType['mutate']>[1],
  ) => void;
}

export const usePushPipelineBoard = (): UsePushPipelineBoardResult => {
  const queryClient = useQueryClient();
  const retryTimeoutsRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());

  useEffect(() => {
    const timeouts = retryTimeoutsRef.current;
    return () => {
      timeouts.forEach((timeoutId) => {
        clearTimeout(timeoutId);
      });
      timeouts.clear();
    };
  }, []);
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
    mutationFn: ({
      leadSnapshot: _lead,
      fromStage: _fromStage,
      retryAttempt: _retryAttempt,
      ...payload
    }) => {
      void _lead;
      void _fromStage;
      void _retryAttempt;
      return Api.transitionPipelineStage(payload);
    },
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
    onError: (error, variables, context) => {
      if (import.meta.env.DEV) {
        console.debug('[usePushPipelineBoard] transition error', { error, variables });
      }

      message.error('Impossibile completare l’azione. Riprova.');

      if (context?.previousSource) {
        queryClient.setQueryData<Lead[]>(context.sourceKey, context.previousSource);
      }
      if (context?.previousTarget) {
        queryClient.setQueryData<Lead[]>(context.targetKey, context.previousTarget);
      }
      if (context?.previousAllLeads) {
        queryClient.setQueryData<Lead[]>(['leads'], context.previousAllLeads);
      }

      if (context) {
        queryClient.invalidateQueries({ queryKey: context.sourceKey });
        queryClient.invalidateQueries({ queryKey: context.targetKey });
      }
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'summary', 'PUSH'] });
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'metrics', 'PUSH'] });
      queryClient.invalidateQueries({ queryKey: ['leads'] });

      if (
        variables &&
        isRetryablePipelineError(error) &&
        (variables.retryAttempt ?? 0) < MAX_RETRY_ATTEMPTS
      ) {
        const timeoutId = setTimeout(() => {
          retryTimeoutsRef.current.delete(timeoutId);
          transitionMutation.mutate({ ...variables, retryAttempt: (variables.retryAttempt ?? 0) + 1 });
        }, RETRY_DELAY_MS);
        retryTimeoutsRef.current.add(timeoutId);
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
    { lead, toStage, extras }: { lead: Lead; toStage: string; extras?: PipelineTransitionExtras },
    options?: Parameters<typeof transitionMutation.mutate>[1],
  ) => {
    const payload: PushTransitionVariables = {
      contactId: lead.contactId,
      pipeline: 'PUSH',
      target: toStage,
      fromStage: lead.status,
      leadSnapshot: lead,
      retryAttempt: 0,
      reason: extras?.reason,
      note: extras?.note,
      clientType: extras?.clientType,
    };

    try {
      transitionMutation.mutate(payload, options);
    } catch (error) {
      if (import.meta.env.DEV) {
        console.error('[usePushPipelineBoard] mutate error', error);
      }
      message.error('Impossibile completare l’azione. Riprova.');
    }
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
