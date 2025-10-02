import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AxiosError, isAxiosError } from 'axios';
import { Alert, App as AntApp, Card, Select, Space, Typography } from 'antd';
import { PipelineBoard } from '../components/PipelineBoard';
import { PullPipelineBoard } from '../components/PullPipelineBoard';
import { LeadQuickModal, type QuickViewTarget } from '../components/LeadQuickModal';
import { PromotionModal } from '../components/PromotionModal';
import { ArchiveModal, type ArchiveTarget } from '../components/ArchiveModal';
import { usePushPipelineBoard } from '../hooks/usePushPipelineBoard';
import { usePullPipelineBoard } from '../hooks/usePullPipelineBoard';
import type { Lead, PipelineType, PullPipelineItem } from '../types';
import { Api } from '../lib';
import type { ArchiveRequest, ArchiveResponse, PromotionRequest, PromotionResponse } from '../lib';
import type { PaginatedContacts } from '../lib';
import { useAuth } from '../context/AuthContext';

type FeedbackEntry = { type: 'success' | 'error'; message: string };

type FeedbackMap = Record<string, FeedbackEntry>;

const makeFeedbackKey = (pipeline: PipelineType, id: string) => `${pipeline}:${id}`;

const DealsBoardPage = () => {
  const [pipeline, setPipeline] = useState<PipelineType>('PUSH');
  const pushBoard = usePushPipelineBoard();
  const pullBoard = usePullPipelineBoard();
  const { message } = AntApp.useApp();
  const queryClient = useQueryClient();
  const { canArchive, canTransition } = useAuth();
  const [quickView, setQuickView] = useState<QuickViewTarget | null>(null);
  const [promotionLead, setPromotionLead] = useState<Lead | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<ArchiveTarget | null>(null);
  const [transitioningLeadId, setTransitioningLeadId] = useState<string | null>(null);
  const [transitioningItemId, setTransitioningItemId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<FeedbackMap>({});
  const feedbackTimers = useRef<Record<string, number>>({});
  const pipelineDndEnabled = import.meta.env.VITE_PIPELINE_DND === 'true';

  useEffect(() => {
    return () => {
      Object.values(feedbackTimers.current).forEach((timer) => window.clearTimeout(timer));
    };
  }, []);

  const scheduleFeedbackClear = (key: string, delay: number) => {
    if (feedbackTimers.current[key]) {
      window.clearTimeout(feedbackTimers.current[key]);
    }
    feedbackTimers.current[key] = window.setTimeout(() => {
      setFeedback((current) => {
        const { [key]: _removed, ...rest } = current;
        return rest;
      });
      delete feedbackTimers.current[key];
    }, delay);
  };

  const setFeedbackEntry = (pipelineType: PipelineType, id: string, entry: FeedbackEntry, duration: number) => {
    const key = makeFeedbackKey(pipelineType, id);
    setFeedback((current) => ({ ...current, [key]: entry }));
    scheduleFeedbackClear(key, duration);
  };

  const parseErrorMessage = (error: unknown, fallback: string) => {
    if (isAxiosError(error)) {
      const axiosError = error as AxiosError<{ detail?: string }>;
      const detail = axiosError.response?.data?.detail;
      if (detail) {
        return detail;
      }
      const status = axiosError.response?.status;
      if (status === 403) {
        return 'Non hai i permessi per questa azione.';
      }
      if (status === 404) {
        return 'Elemento non trovato.';
      }
    }
    if (error instanceof Error) {
      return error.message;
    }
    return fallback;
  };

  const parseTransitionError = (error: unknown) => {
    if (isAxiosError(error)) {
      const status = error.response?.status;
      const detail = (error.response?.data as { detail?: string } | undefined)?.detail;
      if (detail) {
        return detail;
      }
      if (status === 403) {
        return 'Non puoi eseguire questa transizione.';
      }
      if (status === 409) {
        return 'Lo stage è già aggiornato.';
      }
      if (status === 422) {
        return 'Transizione non valida per questo stage.';
      }
    }
    if (error instanceof Error) {
      return error.message;
    }
    return 'Impossibile aggiornare lo stage.';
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
      const errorMessage = parseErrorMessage(error, "Impossibile archiviare l'elemento");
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
      ? pushBoard.error ?? pushBoard.summaryQuery.error ?? pushBoard.metricsQuery.error ?? pushBoard.transitionMutation.error
      : pullBoard.error ?? pullBoard.summaryQuery.error ?? pullBoard.metricsQuery.error ?? pullBoard.transitionMutation.error;

  const feedbackByLead = useMemo(() => {
    return Object.entries(feedback).reduce<Record<string, FeedbackEntry>>((acc, [key, value]) => {
      if (key.startsWith('PUSH:')) {
        acc[key.slice(5)] = value;
      }
      return acc;
    }, {});
  }, [feedback]);

  const feedbackByItem = useMemo(() => {
    return Object.entries(feedback).reduce<Record<string, FeedbackEntry>>((acc, [key, value]) => {
      if (key.startsWith('PULL:')) {
        acc[key.slice(5)] = value;
      }
      return acc;
    }, {});
  }, [feedback]);

  const handlePushTransition = (lead: Lead, targetStageId: string) => {
    setTransitioningLeadId(lead.id);
    pushBoard.transitionLead(
      { lead, toStage: targetStageId },
      {
        onSuccess: () => {
          setFeedbackEntry('PUSH', lead.id, { type: 'success', message: 'Stato aggiornato' }, 3000);
        },
        onError: (error: unknown) => {
          setFeedbackEntry('PUSH', lead.id, { type: 'error', message: parseTransitionError(error) }, 5000);
        },
        onSettled: () => {
          setTransitioningLeadId((current) => (current === lead.id ? null : current));
        },
      },
    );
  };

  const handlePullTransition = (item: PullPipelineItem, targetStageId: string) => {
    setTransitioningItemId(item.id);
    pullBoard.transitionItem(
      { item, toStage: targetStageId },
      {
        onSuccess: () => {
          setFeedbackEntry('PULL', item.id, { type: 'success', message: 'Stato aggiornato' }, 3000);
        },
        onError: (error: unknown) => {
          setFeedbackEntry('PULL', item.id, { type: 'error', message: parseTransitionError(error) }, 5000);
        },
        onSettled: () => {
          setTransitioningItemId((current) => (current === item.id ? null : current));
        },
      },
    );
  };

  if (combinedError) {
    return (
      <Card>
        <Typography.Text type="danger">Errore nel caricamento pipeline: {String(combinedError)}</Typography.Text>
      </Card>
    );
  }

  const openQuickView = (target: QuickViewTarget | null) => {
    setQuickView(target);
  };

  const handleLeadClick = (leadId: string) => {
    const lead = pushBoard.leads.find((item) => item.id === leadId);
    if (lead) {
      openQuickView({ type: 'lead', entity: lead });
    }
  };

  const handlePullItemClick = (itemId: string) => {
    const item = pullBoard.items.find((entry) => entry.id === itemId);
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

      {pipelineDndEnabled ? (
        <Alert
          type="warning"
          showIcon
          message="Il drag & drop della pipeline verrà presto sostituito. Usa il menu azioni per gestire gli stage."
        />
      ) : null}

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
          onTransition={handlePushTransition}
          transitioningLeadId={transitioningLeadId}
          promotingLeadId={promotingLeadId}
          archivingLeadId={archiveTarget?.type === 'PUSH' ? archivingEntityId : null}
          canArchive={canArchive}
          canTransition={canTransition}
          feedbackByLead={feedbackByLead}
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
          canTransition={canTransition}
          onTransition={handlePullTransition}
          transitioningItemId={transitioningItemId}
          feedbackByItem={feedbackByItem}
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
