import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { UseMutationResult, UseQueryResult } from '@tanstack/react-query';
import { Api } from '../lib';
import {
  PIPELINE_PULL_COLUMNS,
  type PullPipelineColumn,
  type PullPipelineItem,
  type PullPipelineMetricsSnapshot,
  type PullPipelineStatus,
  type PullPipelineSummary,
} from '../types';
import type { UpdatePullPipelineStagePayload } from '../lib/api-types';
import { useAuth } from '../context/AuthContext';

interface UsePullPipelineBoardResult {
  itemsQuery: UseQueryResult<PullPipelineItem[], unknown>;
  summaryQuery: UseQueryResult<PullPipelineSummary, unknown>;
  metricsQuery: UseQueryResult<PullPipelineMetricsSnapshot[], unknown>;
  columns: PullPipelineColumn[];
  summary?: PullPipelineSummary;
  metrics?: PullPipelineMetricsSnapshot[];
  isLoading: boolean;
  error: unknown;
  updateStage: UseMutationResult<
    PullPipelineItem,
    unknown,
    UpdatePullPipelineStagePayload & { previousStatus?: PullPipelineStatus },
    unknown
  >;
  onStageChange: (itemId: string, status: PullPipelineStatus) => void;
}

export const usePullPipelineBoard = (): UsePullPipelineBoardResult => {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const actorName = user ? `${user.firstName} ${user.lastName}` : 'Operatore CRM';
  const itemsQuery = useQuery<PullPipelineItem[]>({
    queryKey: ['pipeline', 'items', 'PULL'],
    queryFn: () => Api.getPullPipelineItems(),
  });
  const summaryQuery = useQuery<PullPipelineSummary>({
    queryKey: ['pipeline', 'summary', 'PULL'],
    queryFn: async () => (await Api.getPipelineSummary('PULL')) as PullPipelineSummary,
  });
  const metricsQuery = useQuery<PullPipelineMetricsSnapshot[]>({
    queryKey: ['pipeline', 'metrics', 'PULL'],
    queryFn: async () => (await Api.getPipelineMetrics('PULL')) as PullPipelineMetricsSnapshot[],
  });

  const updateStage = useMutation<
    PullPipelineItem,
    unknown,
    UpdatePullPipelineStagePayload & { previousStatus?: PullPipelineStatus }
  >({
    mutationFn: (payload: UpdatePullPipelineStagePayload) => Api.updatePullPipelineStage(payload),
    onSuccess: (updated, variables) => {
      queryClient.setQueryData<PullPipelineItem[] | undefined>(['pipeline', 'items', 'PULL'], (current) =>
        current ? current.map((item) => (item.id === updated.id ? updated : item)) : current,
      );
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'summary', 'PULL'] });
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'metrics', 'PULL'] });
      void Api.postJournalEvent({
        contactId: updated.contactId,
        pipeline: 'PULL',
        kind: 'STAGE_CHANGE',
        performedAt: new Date().toISOString(),
        actor: actorName,
        fromStage: variables?.previousStatus,
        toStage: variables?.status ?? updated.status,
      }).catch(() => undefined);
    },
  });

  const columns = useMemo<PullPipelineColumn[]>(() => {
    const items = itemsQuery.data ?? [];
    return PIPELINE_PULL_COLUMNS.map((column) => ({
      ...column,
      items: items.filter((item) => item.status === column.status),
    }));
  }, [itemsQuery.data]);

  const onStageChange = (itemId: string, status: PullPipelineStatus) => {
    const previousStatus = itemsQuery.data?.find((item) => item.id === itemId)?.status;
    updateStage.mutate({ itemId, status, previousStatus });
  };

  const isLoading =
    itemsQuery.isLoading || summaryQuery.isLoading || metricsQuery.isLoading || updateStage.isPending;

  return {
    itemsQuery,
    summaryQuery,
    metricsQuery,
    columns,
    summary: summaryQuery.data,
    metrics: metricsQuery.data,
    isLoading,
    error: itemsQuery.error ?? summaryQuery.error ?? metricsQuery.error ?? updateStage.error,
    updateStage,
    onStageChange,
  };
};
