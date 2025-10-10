import { useEffect, useMemo, useRef } from 'react';
import { message } from 'antd';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import type { QueryKey, UseMutationResult, UseQueryResult } from '@tanstack/react-query';
import { Api, isRetryablePipelineError } from '../lib';
import {
  PIPELINE_PULL_COLUMNS,
  type PullPipelineItem,
  type PullPipelineMetricsSnapshot,
  type PullPipelineSummary,
} from '../types';
import type { PipelineTransitionRequest, PipelineTransitionResponse } from '../lib';
import type { PipelineTransitionExtras } from '../domain/pipeline/types';

type PullStageDefinition = (typeof PIPELINE_PULL_COLUMNS)[number];

export interface PullBoardColumn {
  stage: PullStageDefinition;
  items: PullPipelineItem[];
  query: UseQueryResult<PullPipelineItem[], unknown>;
}

const REVALIDATION_OPTIONS = {
  refetchOnWindowFocus: true,
  refetchOnReconnect: true,
  refetchInterval: 60_000,
  refetchIntervalInBackground: true,
} as const;

const buildColumnKey = (stage: string) => ['pipeline', 'column', stage] as const;

const RETRY_DELAY_MS = 2_000;
const MAX_RETRY_ATTEMPTS = 1;

type PullTransitionVariables = PipelineTransitionRequest & {
  fromStage: PullPipelineItem['status'];
  itemSnapshot: PullPipelineItem;
  retryAttempt?: number;
};

type PullTransitionContext = {
  sourceKey: QueryKey;
  targetKey: QueryKey;
  sourceStage: string;
  targetStage: string;
  previousSource?: PullPipelineItem[];
  previousTarget?: PullPipelineItem[];
  previousItems?: PullPipelineItem[];
};

type PullTransitionMutation = UseMutationResult<
  PipelineTransitionResponse,
  unknown,
  PullTransitionVariables,
  PullTransitionContext
>;

interface UsePullPipelineBoardResult {
  columns: PullBoardColumn[];
  items: PullPipelineItem[];
  summary?: PullPipelineSummary;
  metrics?: PullPipelineMetricsSnapshot[];
  summaryQuery: UseQueryResult<PullPipelineSummary, unknown>;
  metricsQuery: UseQueryResult<PullPipelineMetricsSnapshot[], unknown>;
  isLoading: boolean;
  error: unknown;
  transitionMutation: PullTransitionMutation;
  transitionItem: (
    params: { item: PullPipelineItem; toStage: string; extras?: PipelineTransitionExtras },
    options?: Parameters<PullTransitionMutation['mutate']>[1],
  ) => void;
}

export const usePullPipelineBoard = (): UsePullPipelineBoardResult => {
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
  const summaryQuery = useQuery<PullPipelineSummary>({
    queryKey: ['pipeline', 'summary', 'PULL'],
    queryFn: async () => (await Api.getPipelineSummary('PULL')) as PullPipelineSummary,
    ...REVALIDATION_OPTIONS,
  });
  const metricsQuery = useQuery<PullPipelineMetricsSnapshot[]>({
    queryKey: ['pipeline', 'metrics', 'PULL'],
    queryFn: async () => (await Api.getPipelineMetrics('PULL')) as PullPipelineMetricsSnapshot[],
    ...REVALIDATION_OPTIONS,
  });

  const stageQueries = useQueries({
    queries: PIPELINE_PULL_COLUMNS.map((stage) => ({
      queryKey: ['pipeline', 'column', stage.status],
      queryFn: () => Api.getPullPipelineItems({ status: stage.status }),
      staleTime: 30_000,
      ...REVALIDATION_OPTIONS,
    })),
  });

  const transitionMutation = useMutation<
    PipelineTransitionResponse,
    unknown,
    PullTransitionVariables,
    PullTransitionContext
  >({
    mutationFn: ({
      itemSnapshot: _item,
      fromStage: _fromStage,
      retryAttempt: _retryAttempt,
      ...payload
    }) => {
      void _item;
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
        queryClient.cancelQueries({ queryKey: ['pipeline', 'summary', 'PULL'] }),
        queryClient.cancelQueries({ queryKey: ['pipeline', 'metrics', 'PULL'] }),
        queryClient.cancelQueries({ queryKey: ['pipeline', 'items', 'PULL'] }),
      ]);

      const previousSource = queryClient.getQueryData<PullPipelineItem[]>(sourceKey);
      const previousTarget = queryClient.getQueryData<PullPipelineItem[]>(targetKey);
      const previousItems = queryClient.getQueryData<PullPipelineItem[]>(['pipeline', 'items', 'PULL']);

      const optimisticItem: PullPipelineItem = {
        ...variables.itemSnapshot,
        status: targetStage as PullPipelineItem['status'],
      };

      queryClient.setQueryData<PullPipelineItem[]>(sourceKey, (current) =>
        (current ?? []).filter((item) => item.id !== variables.itemSnapshot.id),
      );
      queryClient.setQueryData<PullPipelineItem[]>(targetKey, (current) => {
        const base = current ?? [];
        const filtered = base.filter((item) => item.id !== variables.itemSnapshot.id);
        return [...filtered, optimisticItem];
      });
      queryClient.setQueryData<PullPipelineItem[]>(['pipeline', 'items', 'PULL'], (current) => {
        if (!current) {
          return current;
        }
        return current.map((item) =>
          item.id === variables.itemSnapshot.id ? { ...item, status: optimisticItem.status } : item,
        );
      });

      return {
        sourceKey,
        targetKey,
        sourceStage,
        targetStage,
        previousSource,
        previousTarget,
        previousItems,
      } satisfies PullTransitionContext;
    },
    onError: (error, variables, context) => {
      if (import.meta.env.DEV) {
        console.debug('[usePullPipelineBoard] transition error', { error, variables });
      }

      message.error('Impossibile completare l’azione. Riprova.');

      if (context?.previousSource) {
        queryClient.setQueryData<PullPipelineItem[]>(context.sourceKey, context.previousSource);
      }
      if (context?.previousTarget) {
        queryClient.setQueryData<PullPipelineItem[]>(context.targetKey, context.previousTarget);
      }
      if (context?.previousItems) {
        queryClient.setQueryData<PullPipelineItem[]>(['pipeline', 'items', 'PULL'], context.previousItems);
      }

      if (context) {
        queryClient.invalidateQueries({ queryKey: context.sourceKey });
        queryClient.invalidateQueries({ queryKey: context.targetKey });
      }
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'summary', 'PULL'] });
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'metrics', 'PULL'] });
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'items', 'PULL'] });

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
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'summary', 'PULL'] });
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'metrics', 'PULL'] });
      queryClient.invalidateQueries({ queryKey: buildColumnKey(variables.fromStage) });
      queryClient.invalidateQueries({ queryKey: buildColumnKey(variables.target) });
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'items', 'PULL'] });
      queryClient.invalidateQueries({ queryKey: ['contacts'] });
    },
  });

  const columns = useMemo<PullBoardColumn[]>(() => {
    return PIPELINE_PULL_COLUMNS.map((stage, index) => {
      const query = stageQueries[index];
      const items = query?.data ?? [];
      return { stage, items, query } satisfies PullBoardColumn;
    });
  }, [stageQueries]);

  const items = useMemo<PullPipelineItem[]>(() => columns.flatMap((column) => column.items), [columns]);

  const transitionItem = (
    params: { item: PullPipelineItem; toStage: string; extras?: PipelineTransitionExtras },
    options?: Parameters<typeof transitionMutation.mutate>[1],
  ) => {
    const { item, toStage } = params;
    const payload: PullTransitionVariables = {
      contactId: item.contactId,
      pipeline: 'PULL',
      target: toStage,
      fromStage: item.status,
      itemSnapshot: item,
      retryAttempt: 0,
    };

    try {
      transitionMutation.mutate(payload, options);
    } catch (error) {
      if (import.meta.env.DEV) {
        console.error('[usePullPipelineBoard] mutate error', error);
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
    items,
    summary: summaryQuery.data,
    metrics: metricsQuery.data,
    summaryQuery,
    metricsQuery,
    isLoading,
    error,
    transitionMutation,
    transitionItem,
  };
};
