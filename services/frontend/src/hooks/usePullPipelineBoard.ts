import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { UseQueryResult } from '@tanstack/react-query';
import { Api } from '../lib';
import {
  PIPELINE_PULL_COLUMNS,
  type PullPipelineColumn,
  type PullPipelineItem,
  type PullPipelineMetricsSnapshot,
  type PullPipelineSummary,
} from '../types';

interface UsePullPipelineBoardResult {
  itemsQuery: UseQueryResult<PullPipelineItem[], unknown>;
  summaryQuery: UseQueryResult<PullPipelineSummary, unknown>;
  metricsQuery: UseQueryResult<PullPipelineMetricsSnapshot[], unknown>;
  columns: PullPipelineColumn[];
  summary?: PullPipelineSummary;
  metrics?: PullPipelineMetricsSnapshot[];
  isLoading: boolean;
  error: unknown;
}

export const usePullPipelineBoard = (): UsePullPipelineBoardResult => {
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

  const columns = useMemo<PullPipelineColumn[]>(() => {
    const items = itemsQuery.data ?? [];
    return PIPELINE_PULL_COLUMNS.map((column) => ({
      ...column,
      items: items.filter((item) => item.status === column.status),
    }));
  }, [itemsQuery.data]);

  const isLoading = itemsQuery.isLoading || summaryQuery.isLoading || metricsQuery.isLoading;

  return {
    itemsQuery,
    summaryQuery,
    metricsQuery,
    columns,
    summary: summaryQuery.data,
    metrics: metricsQuery.data,
    isLoading,
    error: itemsQuery.error ?? summaryQuery.error ?? metricsQuery.error,
  };
};
