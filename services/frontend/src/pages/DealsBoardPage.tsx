import { useCallback, useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AxiosError } from 'axios';
import { App as AntApp, Card, Select, Space, Typography } from 'antd';
import { PipelineBoard } from '../components/PipelineBoard';
import { PullPipelineBoard } from '../components/PullPipelineBoard';
import { LeadQuickModal, type QuickViewTarget } from '../components/LeadQuickModal';
import { PromotionModal } from '../components/PromotionModal';
import { ArchiveModal, type ArchiveTarget } from '../components/ArchiveModal';
import { usePushPipelineBoard } from '../hooks/usePushPipelineBoard';
import { usePullPipelineBoard } from '../hooks/usePullPipelineBoard';
import type { Lead, PipelineType, PullPipelineItem } from '../types';
import { PIPELINE_PULL_COLUMNS, PIPELINE_PUSH_STAGES } from '../types';
import { Api } from '../lib';
import type { ArchiveRequest, ArchiveResponse, PromotionRequest, PromotionResponse } from '../lib';
import type { PaginatedContacts } from '../lib';
import { useAuth } from '../context/AuthContext';
import { buildPushStageConfig } from '../domain/pipeline/pushStageMap';
import { buildPullStageConfig } from '../domain/pipeline/pullStageMap';

const DealsBoardPage = () => {
  const [pipeline, setPipeline] = useState<PipelineType>('PUSH');
  const pushBoard = usePushPipelineBoard();
  const pullBoard = usePullPipelineBoard();
  const { message } = AntApp.useApp();
  const queryClient = useQueryClient();
  const { canArchive } = useAuth();
  const [quickView, setQuickView] = useState<QuickViewTarget | null>(null);
  const [promotionLead, setPromotionLead] = useState<Lead | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<ArchiveTarget | null>(null);
  const [recentTransitions, setRecentTransitions] = useState<Record<PipelineType, Set<string>>>(
    () => ({
      PUSH: new Set<string>(),
      PULL: new Set<string>(),
    }),
  );

  const pushStageConfig = useMemo(() => buildPushStageConfig(PIPELINE_PUSH_STAGES), []);
  const pullStageConfig = useMemo(() => buildPullStageConfig(PIPELINE_PULL_COLUMNS), []);

  const markTransition = useCallback((pipelineType: PipelineType, entityId: string) => {
    setRecentTransitions((previous) => {
      const updated = { ...previous, [pipelineType]: new Set(previous[pipelineType]) };
      updated[pipelineType].add(entityId);
      return updated;
    });

    setTimeout(() => {
      setRecentTransitions((previous) => {
        const currentSet = previous[pipelineType];
        if (!currentSet.has(entityId)) {
          return previous;
        }
        const updatedSet = new Set(currentSet);
        updatedSet.delete(entityId);
        return { ...previous, [pipelineType]: updatedSet };
      });
    }, 3000);
  }, []);

  const parseErrorMessage = (error: unknown, fallback: string) => {
    if ((error as AxiosError)?.isAxiosError) {
      const axiosError = error as AxiosError<{ detail?: string }>;
      const detail = axiosError.response?.data?.detail;
      if (detail) {
        return detail;
      }
    }
    if (error instanceof Error) {
      return error.message;
    }
    return fallback;
  };

  const promotionMutation = useMutation<PromotionResponse, unknown, { lead: Lead; note?: string }>({
    mutationFn: ({ lead, note }) =>
      Api.promoteToPull({
        contactId: lead.contactId,
        fromPipeline: 'PUSH',
        fromStage: lead.status,
        toPipeline: 'PULL',
        toStage: 'NUOVO_ORDINE',
        note,
      } satisfies PromotionRequest),
    onSuccess: (response, variables) => {
      message.success('Cliente promosso nella pipeline PULL');
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'summary', 'PUSH'] });
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'metrics', 'PUSH'] });
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'items', 'PULL'] });
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'summary', 'PULL'] });
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'metrics', 'PULL'] });
      queryClient.invalidateQueries({ queryKey: ['contacts'] });
      queryClient.invalidateQueries({
        predicate: ({ queryKey }) => Array.isArray(queryKey) && queryKey[0] === 'journal' && queryKey.includes(variables.lead.contactId),
      });
      queryClient.setQueryData<Lead[] | undefined>(['leads'], (current) =>
        current
          ? current.map((lead) =>
              lead.id === variables.lead.id
                ? { ...lead, status: 'ATTIVO', stage: 'ATTIVO', updatedAt: new Date().toISOString() }
                : lead,
            )
          : current,
      );
      queryClient.setQueryData<PaginatedContacts | undefined>(['contacts'], (current) => {
        if (!current) {
          return current;
        }
        return {
          ...current,
          items: current.items.map((contact) =>
            contact.id === variables.lead.contactId
              ? {
                  ...contact,
                  isActive: true,
                  tags: response.tags.length ? response.tags : contact.tags,
                }
              : contact,
          ),
        };
      });
      setPromotionLead(null);
    },
    onError: (error) => {
      message.error(parseErrorMessage(error, 'Impossibile promuovere il lead'));
    },
  });

  const archiveMutation = useMutation<ArchiveResponse, unknown, { target: ArchiveTarget; reason: string }>({
    mutationFn: ({ target, reason }) => {
      const payload: ArchiveRequest =
        target.type === 'PUSH'
          ? {
              contactId: target.lead.contactId,
              pipeline: 'PUSH',
              stage: target.lead.status,
              reason,
            }
          : {
              contactId: target.item.contactId,
              pipeline: 'PULL',
              stage: target.item.status,
              reason,
            };
      return Api.archiveLead(payload);
    },
    onSuccess: (response, variables) => {
      if (response.requiresApproval) {
        message.info('Archiviazione inviata: in attesa di approvazione');
      } else {
        message.success('Elemento archiviato correttamente');
      }

      const target = variables.target;

      if (!response.requiresApproval) {
        if (target.type === 'PUSH') {
          queryClient.setQueryData<Lead[] | undefined>(['leads'], (current) =>
            current ? current.filter((lead) => lead.id !== target.lead.id) : current,
          );
        } else {
          queryClient.setQueryData<PullPipelineItem[] | undefined>(['pipeline', 'items', 'PULL'], (current) =>
            current ? current.filter((item) => item.id !== target.item.id) : current,
          );
        }
      }

      queryClient.invalidateQueries({ queryKey: ['pipeline', 'summary', 'PUSH'] });
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'metrics', 'PUSH'] });
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'summary', 'PULL'] });
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'metrics', 'PULL'] });
      queryClient.invalidateQueries({ queryKey: ['contacts'] });
      queryClient.invalidateQueries({
        predicate: ({ queryKey }) => Array.isArray(queryKey) && queryKey[0] === 'journal' && queryKey.includes(response.contactId),
      });

      if (response.membership?.isActive === false) {
        const contactId = response.contactId;
        queryClient.setQueryData<PaginatedContacts | undefined>(['contacts'], (current) => {
          if (!current) {
            return current;
          }
          return {
            ...current,
            items: current.items.map((contact) =>
              contact.id === contactId
                ? {
                    ...contact,
                    isActive: false,
                    tags: (contact.tags ?? []).filter((tag) => tag !== 'CLIENTE_ATTIVO'),
                  }
                : contact,
            ),
          };
        });
      }

      setArchiveTarget(null);
    },
    onError: (error) => {
      const errorMessage = parseErrorMessage(error, 'Impossibile archiviare l\'elemento');
      message.error(errorMessage);
    },
  });

  const promotingLeadId = useMemo(() => (promotionMutation.isPending ? promotionLead?.id ?? null : null), [
    promotionMutation.isPending,
    promotionLead,
  ]);

  const archivingEntityId = useMemo(() => {
    if (!archiveTarget || !archiveMutation.isPending) {
      return null;
    }
    return archiveTarget.type === 'PUSH' ? archiveTarget.lead.id : archiveTarget.item.id;
  }, [archiveMutation.isPending, archiveTarget]);

  const combinedError =
    pipeline === 'PUSH'
      ? pushBoard.error ?? pushBoard.summaryQuery.error ?? pushBoard.metricsQuery.error
      : pullBoard.error ?? pullBoard.summaryQuery.error ?? pullBoard.metricsQuery.error;

  if (combinedError) {
    return (
      <Card>
        <Typography.Text type="danger">
          Errore nel caricamento pipeline: {String(combinedError)}
        </Typography.Text>
      </Card>
    );
  }

  const openQuickView = (target: QuickViewTarget | null) => {
    setQuickView(target);
  };

  const handleLeadClick = (leadId: string) => {
    const lead = (pushBoard.data ?? []).find((item) => item.id === leadId);
    if (lead) {
      openQuickView({ type: 'lead', entity: lead });
    }
  };

  const handlePullItemClick = (itemId: string) => {
    const item = (pullBoard.itemsQuery.data ?? []).find((entry) => entry.id === itemId);
    if (item) {
      openQuickView({ type: 'pull', entity: item });
    }
  };

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <Space align="center" style={{ justifyContent: 'space-between' }}>
        <Typography.Title level={3} style={{ margin: 0 }}>
          Gestione pipeline
        </Typography.Title>
        <Select<PipelineType>
          value={pipeline}
          onChange={(value) => setPipeline(value)}
          options={[
            { value: 'PUSH', label: 'Prospect PUSH' },
            { value: 'PULL', label: 'Clienti attivi PULL' },
          ]}
          style={{ minWidth: 220 }}
        />
      </Space>

      {pipeline === 'PUSH' ? (
        <PipelineBoard
          columns={pushBoard.columns}
          summary={pushBoard.summary}
          loading={pushBoard.isLoading}
          onLeadClick={handleLeadClick}
          onPromoteLead={(lead) => {
            setPromotionLead(lead);
          }}
          onArchiveLead={canArchive ? (lead) => setArchiveTarget({ type: 'PUSH', lead }) : undefined}
          promotingLeadId={promotingLeadId}
          archivingLeadId={archiveTarget?.type === 'PUSH' ? archivingEntityId : null}
          canArchive={canArchive}
          pipelineType="PUSH"
          stageConfig={pushStageConfig}
          recentlyTransitioned={recentTransitions.PUSH}
          onTransitionSuccess={(entityId) => markTransition('PUSH', entityId)}
        />
      ) : (
        <PullPipelineBoard
          columns={pullBoard.columns}
          summary={pullBoard.summary}
          metrics={pullBoard.metrics}
          loading={pullBoard.isLoading}
          onItemClick={handlePullItemClick}
          onArchiveItem={canArchive ? (item) => setArchiveTarget({ type: 'PULL', item }) : undefined}
          archivingItemId={archiveTarget?.type === 'PULL' ? archivingEntityId : null}
          canArchive={canArchive}
          stageConfig={pullStageConfig}
          recentlyTransitioned={recentTransitions.PULL}
          onTransitionSuccess={(entityId) => markTransition('PULL', entityId)}
        />
      )}

      <LeadQuickModal open={!!quickView} target={quickView} onClose={() => openQuickView(null)} />
      <PromotionModal
        open={!!promotionLead}
        lead={promotionLead}
        confirmLoading={promotionMutation.isPending}
        onCancel={() => {
          setPromotionLead(null);
          promotionMutation.reset();
        }}
        onConfirm={(values) => {
          if (promotionLead) {
            promotionMutation.mutate({ lead: promotionLead, note: values.note });
          }
        }}
      />
      <ArchiveModal
        open={!!archiveTarget}
        target={archiveTarget}
        confirmLoading={archiveMutation.isPending}
        onCancel={() => {
          setArchiveTarget(null);
          archiveMutation.reset();
        }}
        onConfirm={(reason) => {
          if (archiveTarget) {
            archiveMutation.mutate({ target: archiveTarget, reason });
          }
        }}
      />
    </div>
  );
};

export default DealsBoardPage;
