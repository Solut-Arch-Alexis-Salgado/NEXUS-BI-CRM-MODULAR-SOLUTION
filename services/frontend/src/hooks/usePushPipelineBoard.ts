import { useEffect, useMemo, useRef } from 'react';
import { message } from 'antd';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import type { QueryKey, UseMutationResult, UseQueryResult } from '@tanstack/react-query';
import { Api, isRetryablePipelineError, type PromotionRequest, type PromotionResponse } from '../lib';
import {
  PIPELINE_PUSH_STAGES,
  type ClientType,
  type Lead,
  type PipelineMetricSnapshot,
  type PipelineSummary,
} from '../types';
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

type PromoteVariables = { lead: Lead; note?: string };
type PromoteContext = {
  stageKey: QueryKey;
  stageId: Lead['status'];
  previousStage?: Lead[];
  previousAllLeads?: Lead[];
};

type PromoteMutationType = UseMutationResult<PromotionResponse, unknown, PromoteVariables, PromoteContext>;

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
  promoteMutation: PromoteMutationType;
  promoteLead: (
    params: { lead: Lead; note?: string },
    options?: Parameters<PromoteMutationType['mutate']>[1],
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

      const normalizedClientType = (variables.clientType ?? undefined) as ClientType | undefined;
      const optimisticClientType = normalizedClientType ?? variables.leadSnapshot.clientType;
      const optimisticLead: Lead = {
        ...variables.leadSnapshot,
        status: targetStage as Lead['status'],
        stage: targetStage as Lead['status'],
        updatedAt: new Date().toISOString(),
        clientType: optimisticClientType,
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

  const promoteMutation = useMutation<PromotionResponse, unknown, PromoteVariables, PromoteContext>({
    mutationFn: ({ lead, note }) => {
      const payload: PromotionRequest = {
        contactId: lead.contactId,
        fromPipeline: 'PUSH',
        fromStage: lead.status,
        toPipeline: 'PULL',
        toStage: 'NUOVO_ORDINE',
        note,
      };
      return Api.promoteToPull(payload);
    },
    onMutate: async ({ lead }) => {
      const stageId = lead.status;
      const stageKey = buildColumnKey(stageId);

      await Promise.all([
        queryClient.cancelQueries({ queryKey: stageKey }),
        queryClient.cancelQueries({ queryKey: ['pipeline', 'summary', 'PUSH'] }),
        queryClient.cancelQueries({ queryKey: ['pipeline', 'metrics', 'PUSH'] }),
        queryClient.cancelQueries({ queryKey: ['leads'] }),
      ]);

      const previousStage = queryClient.getQueryData<Lead[]>(stageKey);
      const previousAllLeads = queryClient.getQueryData<Lead[]>(['leads']);

      queryClient.setQueryData<Lead[]>(stageKey, (current) =>
        (current ?? []).filter((candidate) => candidate.id !== lead.id),
      );
      queryClient.setQueryData<Lead[]>(['leads'], (current) =>
        current ? current.filter((candidate) => candidate.id !== lead.id) : current,
      );

      return {
        stageKey,
        stageId,
        previousStage,
        previousAllLeads,
      } satisfies PromoteContext;
    },
    onError: (error, _variables, context) => {
      if (import.meta.env.DEV) {
        console.debug('[usePushPipelineBoard] promotion error', error);
      }

      message.error('Impossibile promuovere il lead. Riprova.');

      if (context?.previousStage) {
        queryClient.setQueryData<Lead[]>(context.stageKey, context.previousStage);
      }
      if (context?.previousAllLeads) {
        queryClient.setQueryData<Lead[]>(['leads'], context.previousAllLeads);
      }

      if (context) {
        queryClient.invalidateQueries({ queryKey: context.stageKey });
      }
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'summary', 'PUSH'] });
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'metrics', 'PUSH'] });
      queryClient.invalidateQueries({ queryKey: ['leads'] });
    },
    onSuccess: (_response, variables) => {
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'summary', 'PUSH'] });
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'metrics', 'PUSH'] });
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'summary', 'PULL'] });
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'metrics', 'PULL'] });
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'items', 'PULL'] });
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'column', variables.lead.status] });
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'column', 'NUOVO_ORDINE'] });
      queryClient.invalidateQueries({ queryKey: ['contacts'] });
    },
    onSettled: (_data, _error, _variables, context) => {
      if (context) {
        queryClient.invalidateQueries({ queryKey: context.stageKey });
      }
      queryClient.invalidateQueries({ queryKey: ['leads'] });
    },
  });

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

  const promoteLead = (
    { lead, note }: { lead: Lead; note?: string },
    options?: Parameters<typeof promoteMutation.mutate>[1],
  ) => {
    try {
      promoteMutation.mutate({ lead, note }, options);
    } catch (error) {
      if (import.meta.env.DEV) {
        console.error('[usePushPipelineBoard] promote mutate error', error);
      }
      message.error('Impossibile promuovere il lead. Riprova.');
    }
  };

  const isLoading =
    stageQueries.some((query) => query.isLoading) ||
    summaryQuery.isLoading ||
    metricsQuery.isLoading ||
    transitionMutation.isPending ||
    promoteMutation.isPending;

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
    promoteMutation,
    promoteLead,
  };
};
