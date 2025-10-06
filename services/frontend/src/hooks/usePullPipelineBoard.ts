import { useMemo } from 'react';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import type { UseMutationResult, UseQueryResult } from '@tanstack/react-query';
import { Api } from '../lib';
import {
  PIPELINE_PULL_COLUMNS,
  type PullPipelineItem,
  type PullPipelineMetricsSnapshot,
  type PullPipelineSummary,
} from '../types';
import type { PipelineTransitionRequest, PipelineTransitionResponse } from '../lib';

type PullStageDefinition = (typeof PIPELINE_PULL_COLUMNS)[number];

export interface PullBoardColumn {
  stage: PullStageDefinition;
  items: PullPipelineItem[];
  query: UseQueryResult<PullPipelineItem[], unknown>;
}

type PullTransitionMutation = UseMutationResult<
  PipelineTransitionResponse,
  unknown,
  PipelineTransitionRequest,
  unknown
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
    params: { item: PullPipelineItem; toStage: string },
    options?: Parameters<PullTransitionMutation['mutate']>[1],
  ) => void;
}

export const usePullPipelineBoard = (): UsePullPipelineBoardResult => {
  const queryClient = useQueryClient();
  const summaryQuery = useQuery<PullPipelineSummary>({
    queryKey: ['pipeline', 'summary', 'PULL'],
    queryFn: async () => (await Api.getPipelineSummary('PULL')) as PullPipelineSummary,
  });
  const metricsQuery = useQuery<PullPipelineMetricsSnapshot[]>({
    queryKey: ['pipeline', 'metrics', 'PULL'],
    queryFn: async () => (await Api.getPipelineMetrics('PULL')) as PullPipelineMetricsSnapshot[],
  });

  const stageQueries = useQueries({
    queries: PIPELINE_PULL_COLUMNS.map((stage) => ({
      queryKey: ['pipeline', 'column', stage.status],
      queryFn: () => Api.getPullPipelineItems({ status: stage.status }),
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
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'summary', 'PULL'] });
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'metrics', 'PULL'] });
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'items', 'PULL'] });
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
    { item, toStage }: { item: PullPipelineItem; toStage: string },
    options?: Parameters<typeof transitionMutation.mutate>[1],
  ) => {
    const payload: PipelineTransitionRequest = {
      contactId: item.contactId,
      pipeline: 'PULL',
      target: toStage,
    };

    const mutateOptions = options ?? ({} as Parameters<typeof transitionMutation.mutate>[1]);

    transitionMutation.mutate(payload, {
      ...mutateOptions,
      onSuccess: (data, variables, context) => {
        queryClient.invalidateQueries({ queryKey: ['pipeline', 'column', item.status] });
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
