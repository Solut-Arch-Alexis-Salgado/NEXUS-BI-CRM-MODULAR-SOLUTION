import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { QueryKey } from '@tanstack/react-query';
import { AxiosError, isAxiosError } from 'axios';
import { Alert, App as AntApp, Card, Form, Input, Modal, Select, Space, Typography } from 'antd';
import { PipelineBoard } from '../components/PipelineBoard';
import { PullPipelineBoard } from '../components/PullPipelineBoard';
import { LeadQuickModal, type QuickViewTarget } from '../components/LeadQuickModal';
import { PromotionModal } from '../components/PromotionModal';
import { ArchiveModal, type ArchiveTarget } from '../components/ArchiveModal';
import { usePushPipelineBoard } from '../hooks/usePushPipelineBoard';
import { usePullPipelineBoard } from '../hooks/usePullPipelineBoard';
import type { ClientType, Lead, PipelineType, PullPipelineItem } from '../types';
import { Api } from '../lib';
import { getArchiveReasons } from '../domain/pipeline/archive';
import type { PipelineTransitionExtras } from '../domain/pipeline/types';
import type { ArchiveReason, ArchiveRequest, ArchiveResponse } from '../lib';
import type { PaginatedContacts } from '../lib';
import { useAuth } from '../context/AuthContext';

type FeedbackEntry = { type: 'success' | 'error'; message: string };

type FeedbackMap = Record<string, FeedbackEntry>;

type ArchiveMode = 'standard' | 'success';
type ArchiveOutcome = 'success' | 'negative';

interface ArchiveMutationVariables {
  target: ArchiveTarget;
  reason: ArchiveReason;
  note?: string | null;
  mode: ArchiveMode;
}

type ArchiveMutationContext = {
  pipeline: PipelineType;
  sourceStage: string;
  sourceKey: QueryKey;
  previousSource?: Lead[] | PullPipelineItem[];
  previousLeads?: Lead[];
  previousItems?: PullPipelineItem[];
};

const makeFeedbackKey = (pipeline: PipelineType, id: string) => `${pipeline}:${id}`;

const DealsBoardPage = () => {
  const [pipeline, setPipeline] = useState<PipelineType>('PUSH');
  const pushBoard = usePushPipelineBoard();
  const pullBoard = usePullPipelineBoard();
  const { message } = AntApp.useApp();
  const queryClient = useQueryClient();
  const { canArchive, canTransition, user } = useAuth();
  const [quickView, setQuickView] = useState<QuickViewTarget | null>(null);
  const [promotionLead, setPromotionLead] = useState<Lead | null>(null);
  const [archiveFlow, setArchiveFlow] = useState<
    { target: ArchiveTarget; mode: ArchiveMode; outcome: ArchiveOutcome } | null
  >(null);
  const [transitioningLeadId, setTransitioningLeadId] = useState<string | null>(null);
  const [transitioningItemId, setTransitioningItemId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<FeedbackMap>({});
  const [lostTransition, setLostTransition] = useState<
    { lead: Lead; toStage: string; extras?: PipelineTransitionExtras } | null
  >(null);
  const [clientTypeByLead, setClientTypeByLead] = useState<Record<string, ClientType | undefined>>({});
  const [lostForm] = Form.useForm<{ note: string }>();
  const feedbackTimers = useRef<Record<string, number>>({});
  const pipelineDndEnabled = import.meta.env.VITE_PIPELINE_DND === 'true';

  useEffect(() => {
    return () => {
      Object.values(feedbackTimers.current).forEach((timer) => window.clearTimeout(timer));
    };
  }, []);

  useEffect(() => {
    const visibleIds = new Set(pushBoard.leads.map((lead) => lead.id));
    const serverValues = pushBoard.leads.reduce<Record<string, ClientType | undefined>>((acc, lead) => {
      if (lead.clientType) {
        acc[lead.id] = lead.clientType;
      }
      return acc;
    }, {});
    setClientTypeByLead((current) => {
      const next: Record<string, ClientType | undefined> = {};
      let changed = false;

      pushBoard.leads.forEach((lead) => {
        const serverValue = serverValues[lead.id];
        if (serverValue) {
          next[lead.id] = serverValue;
          if (current[lead.id] !== serverValue) {
            changed = true;
          }
        } else if (current[lead.id]) {
          next[lead.id] = current[lead.id];
        }
      });

      Object.keys(current).forEach((id) => {
        if (!visibleIds.has(id)) {
          changed = true;
        }
      });

      const currentKeys = Object.keys(current);
      const nextKeys = Object.keys(next);
      if (!changed && currentKeys.length === nextKeys.length) {
        const allEqual = nextKeys.every((key) => current[key] === next[key]);
        if (allEqual) {
          return current;
        }
      }

      return next;
    });
  }, [pushBoard.leads]);

  const scheduleFeedbackClear = (key: string, delay: number) => {
    if (feedbackTimers.current[key]) {
      window.clearTimeout(feedbackTimers.current[key]);
    }
    feedbackTimers.current[key] = window.setTimeout(() => {
      setFeedback((current) => {
        if (!(key in current)) {
          return current;
        }
        const next = { ...current };
        delete next[key];
        return next;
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
        return 'Transizione non consentita: membership o stage non valido.';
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

  const archiveMutation = useMutation<ArchiveResponse, unknown, ArchiveMutationVariables, ArchiveMutationContext>({
    mutationFn: ({ target, reason, note }) => {
      const contactId = target.type === 'PUSH' ? target.lead.contactId : target.item.contactId;
      const payload: ArchiveRequest = {
        reason,
        note: note ?? undefined,
      };
      return Api.archiveContact(contactId, payload);
    },
    onMutate: async (variables) => {
      const { target } = variables;
      if (target.type === 'PUSH') {
        const sourceStage = target.lead.status;
        const sourceKey: QueryKey = ['pipeline', 'column', sourceStage];
        await Promise.all([
          queryClient.cancelQueries({ queryKey: sourceKey }),
          queryClient.cancelQueries({ queryKey: ['pipeline', 'summary', 'PUSH'] }),
          queryClient.cancelQueries({ queryKey: ['pipeline', 'metrics', 'PUSH'] }),
          queryClient.cancelQueries({ queryKey: ['leads'] }),
        ]);

        const previousSource = queryClient.getQueryData<Lead[]>(sourceKey);
        const previousLeads = queryClient.getQueryData<Lead[]>(['leads']);

        queryClient.setQueryData<Lead[]>(sourceKey, (current) =>
          (current ?? []).filter((lead) => lead.id !== target.lead.id),
        );
        queryClient.setQueryData<Lead[]>(['leads'], (current) =>
          current ? current.filter((lead) => lead.id !== target.lead.id) : current,
        );

        return {
          pipeline: 'PUSH',
          sourceStage,
          sourceKey,
          previousSource,
          previousLeads,
        } satisfies ArchiveMutationContext;
      }

      const sourceStage = target.item.status;
      const sourceKey: QueryKey = ['pipeline', 'column', sourceStage];
      await Promise.all([
        queryClient.cancelQueries({ queryKey: sourceKey }),
        queryClient.cancelQueries({ queryKey: ['pipeline', 'summary', 'PULL'] }),
        queryClient.cancelQueries({ queryKey: ['pipeline', 'metrics', 'PULL'] }),
        queryClient.cancelQueries({ queryKey: ['pipeline', 'items', 'PULL'] }),
      ]);

      const previousSource = queryClient.getQueryData<PullPipelineItem[]>(sourceKey);
      const previousItems = queryClient.getQueryData<PullPipelineItem[]>(['pipeline', 'items', 'PULL']);

      queryClient.setQueryData<PullPipelineItem[]>(sourceKey, (current) =>
        (current ?? []).filter((item) => item.id !== target.item.id),
      );
      queryClient.setQueryData<PullPipelineItem[]>(['pipeline', 'items', 'PULL'], (current) =>
        current ? current.filter((item) => item.id !== target.item.id) : current,
      );

      return {
        pipeline: 'PULL',
        sourceStage,
        sourceKey,
        previousSource,
        previousItems,
      } satisfies ArchiveMutationContext;
    },
    onError: (error, _variables, context) => {
      const errorMessage = parseErrorMessage(error, "Impossibile archiviare l'elemento");
      message.error(errorMessage);
      if (!context) {
        return;
      }
      if (context.pipeline === 'PUSH') {
        if (context.previousSource) {
          queryClient.setQueryData<Lead[]>(context.sourceKey, context.previousSource as Lead[]);
        }
        if (context.previousLeads) {
          queryClient.setQueryData<Lead[]>(['leads'], context.previousLeads);
        }
      } else {
        if (context.previousSource) {
          queryClient.setQueryData<PullPipelineItem[]>(context.sourceKey, context.previousSource as PullPipelineItem[]);
        }
        if (context.previousItems) {
          queryClient.setQueryData<PullPipelineItem[]>(['pipeline', 'items', 'PULL'], context.previousItems);
        }
      }
    },
    onSuccess: (response, variables, context) => {
      message.success('Contatto archiviato');
      if (response.requiresApproval) {
        message.info('Archiviazione inviata: in attesa di approvazione');
      }

      const contactId = response.contactId;
      const becameActive =
        response.membership?.isActive ?? (variables.mode === 'success' ? true : undefined);
      const becameInactive = response.membership?.isActive === false;

      if (variables.target.type === 'PUSH') {
        queryClient.invalidateQueries({ queryKey: ['pipeline', 'summary', 'PUSH'] });
        queryClient.invalidateQueries({ queryKey: ['pipeline', 'metrics', 'PUSH'] });
        queryClient.invalidateQueries({ queryKey: ['pipeline', 'column', context?.sourceStage ?? variables.target.lead.status] });
        queryClient.invalidateQueries({ queryKey: ['leads'] });
      } else {
        queryClient.invalidateQueries({ queryKey: ['pipeline', 'summary', 'PULL'] });
        queryClient.invalidateQueries({ queryKey: ['pipeline', 'metrics', 'PULL'] });
        queryClient.invalidateQueries({ queryKey: ['pipeline', 'column', context?.sourceStage ?? variables.target.item.status] });
        queryClient.invalidateQueries({ queryKey: ['pipeline', 'items', 'PULL'] });
      }

      queryClient.invalidateQueries({ queryKey: ['contacts'] });
      queryClient.invalidateQueries({ queryKey: ['membership', contactId] });
      queryClient.invalidateQueries({
        predicate: ({ queryKey }) => Array.isArray(queryKey) && queryKey[0] === 'journal' && queryKey.includes(contactId),
      });

      queryClient.setQueryData<PaginatedContacts | undefined>(['contacts'], (current) => {
        if (!current) {
          return current;
        }
        return {
          ...current,
          items: current.items.map((contact) => {
            if (contact.id !== contactId) {
              return contact;
            }
            const nextTags = new Set(contact.tags ?? []);
            if (becameActive === true) {
              nextTags.add('CLIENTE_ATTIVO');
            }
            if (becameInactive) {
              nextTags.delete('CLIENTE_ATTIVO');
            }
            return {
              ...contact,
              isActive:
                becameActive === true ? true : becameInactive ? false : contact.isActive,
              tags: Array.from(nextTags),
            };
          }),
        } satisfies PaginatedContacts;
      });

      setArchiveFlow(null);
    },
    onSettled: (_data, _error, _variables, context) => {
      if (!context) {
        return;
      }
      if (context.pipeline === 'PUSH') {
        queryClient.invalidateQueries({ queryKey: context.sourceKey });
        queryClient.invalidateQueries({ queryKey: ['pipeline', 'summary', 'PUSH'] });
        queryClient.invalidateQueries({ queryKey: ['pipeline', 'metrics', 'PUSH'] });
        queryClient.invalidateQueries({ queryKey: ['leads'] });
      } else {
        queryClient.invalidateQueries({ queryKey: context.sourceKey });
        queryClient.invalidateQueries({ queryKey: ['pipeline', 'summary', 'PULL'] });
        queryClient.invalidateQueries({ queryKey: ['pipeline', 'metrics', 'PULL'] });
        queryClient.invalidateQueries({ queryKey: ['pipeline', 'items', 'PULL'] });
      }
      queryClient.invalidateQueries({ queryKey: ['contacts'] });
    },
  });

  const promotingLeadId = useMemo(
    () => (pushBoard.promoteMutation.isPending ? promotionLead?.id ?? null : null),
    [pushBoard.promoteMutation.isPending, promotionLead],
  );

  const archiveTarget = archiveFlow?.target ?? null;
  const archiveMode = archiveFlow?.mode ?? 'standard';
  const archiveOutcome: ArchiveOutcome = archiveFlow?.outcome ?? 'negative';
  const archiveStage = archiveTarget
    ? archiveTarget.type === 'PULL'
      ? archiveTarget.item.status
      : archiveTarget.lead.status
    : null;
  const archivePipeline: PipelineType | null = archiveTarget?.type ?? null;
  const archiveReasons = useMemo(() => {
    if (!archivePipeline || !archiveStage) {
      return [];
    }
    return getArchiveReasons(archivePipeline, archiveStage, archiveOutcome);
  }, [archiveOutcome, archivePipeline, archiveStage]);
  const archiveReasonOptions = archiveReasons.map((reason) => ({
    value: reason as ArchiveReason,
    label: reason,
  }));
  const archiveDefaultReason: ArchiveReason | undefined = archiveReasonOptions[0]?.value;
  const archiveNoteRequired =
    archiveOutcome === 'success' ? false : archiveStage === 'PERSO' || archiveStage === 'NUOVI';
  const archiveReasonDisabled = archiveOutcome === 'success';

  useEffect(() => {
    if (!archiveFlow || archiveFlow.outcome !== 'success' || archiveMutation.isPending) {
      return;
    }
    archiveMutation.mutate({
      target: archiveFlow.target,
      reason: 'Successfully',
      note: null,
      mode: archiveFlow.mode,
    });
  }, [archiveFlow, archiveMutation]);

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

  const logLostNote = (lead: Lead, toStage: string, note: string) => {
    const trimmed = note.trim();
    if (!trimmed) {
      return;
    }
    const actor = user?.email ?? user?.id ?? 'unknown';
    Api.postJournalEvent({
      contact_id: lead.contactId,
      pipeline_type: 'PUSH',
      type: 'stage_transition',
      performed_at: new Date().toISOString(),
      performed_by: actor,
      from_stage: lead.status,
      to_stage: toStage,
      note: trimmed,
    })
      .then(() => {
        queryClient.invalidateQueries({
          predicate: ({ queryKey }) =>
            Array.isArray(queryKey) && queryKey[0] === 'journal' && queryKey.includes(lead.contactId),
        });
      })
      .catch((error) => {
        console.warn('Impossibile registrare la nota di chiusura', error);
      });
  };

  const executePushTransition = (
    lead: Lead,
    targetStageId: string,
    options?: { lossNote?: string; extras?: PipelineTransitionExtras },
  ) => {
    const trimmedNote = options?.lossNote?.trim();
    const extras = options?.extras;
    const transitionExtras: PipelineTransitionExtras | undefined = trimmedNote
      ? { ...extras, note: trimmedNote }
      : extras;
    setTransitioningLeadId(lead.id);
    pushBoard.transitionLead(
      { lead, toStage: targetStageId, extras: transitionExtras },
      {
        onSuccess: () => {
          setFeedbackEntry('PUSH', lead.id, { type: 'success', message: 'Stato aggiornato' }, 3000);
          if (transitionExtras?.clientType) {
            setClientTypeByLead((current) => ({
              ...current,
              [lead.id]: transitionExtras.clientType,
            }));
          }
          if (trimmedNote) {
            logLostNote(lead, targetStageId, trimmedNote);
          }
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

  const handlePushTransition = (
    lead: Lead,
    targetStageId: string,
    extras?: PipelineTransitionExtras,
  ) => {
    if (targetStageId === 'PERSO') {
      lostForm.setFieldsValue({ note: extras?.note ?? '' });
      setLostTransition({ lead, toStage: targetStageId, extras });
      return;
    }
    executePushTransition(lead, targetStageId, { extras });
  };

  const handleLostModalCancel = () => {
    lostForm.resetFields();
    setLostTransition(null);
  };

  const handleLostModalConfirm = async () => {
    if (!lostTransition) {
      return;
    }
    try {
      const values = await lostForm.validateFields();
      const note = values.note.trim();
      lostForm.resetFields();
      setLostTransition(null);
      executePushTransition(lostTransition.lead, lostTransition.toStage, {
        lossNote: note,
        extras: lostTransition.extras,
      });
    } catch {
      // validation errors are handled by the form
    }
  };

  const handlePullTransition = (
    item: PullPipelineItem,
    targetStageId: string,
    extras?: PipelineTransitionExtras,
  ) => {
    setTransitioningItemId(item.id);
    pullBoard.transitionItem(
      { item, toStage: targetStageId, extras },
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
            onArchiveLead={
              canArchive
                ? (lead, outcome) =>
                    setArchiveFlow({
                      target: { type: 'PUSH', lead },
                      mode: outcome === 'success' ? 'success' : 'standard',
                      outcome,
                    })
                : undefined
            }
            onArchiveLeadSuccessfully={
              canArchive
                ? (lead) =>
                    setArchiveFlow({
                      target: { type: 'PUSH', lead },
                      mode: 'success',
                      outcome: 'success',
                    })
                : undefined
            }
            onTransition={handlePushTransition}
            transitioningLeadId={transitioningLeadId}
            promotingLeadId={promotingLeadId}
            archivingLeadId={archiveTarget?.type === 'PUSH' ? archivingEntityId : null}
            canArchive={canArchive}
            canTransition={canTransition}
            feedbackByLead={feedbackByLead}
            clientTypeByLead={clientTypeByLead}
          />
      ) : (
        <PullPipelineBoard
          columns={pullBoard.columns}
          summary={pullBoard.summary}
          metrics={pullBoard.metrics}
          loading={pullBoard.isLoading}
          onItemClick={handlePullItemClick}
          onArchiveItem={
            canArchive
              ? (item, outcome) =>
                  setArchiveFlow({
                    target: { type: 'PULL', item },
                    mode: outcome === 'success' ? 'success' : 'standard',
                    outcome,
                  })
              : undefined
          }
          onArchiveItemSuccessfully={
            canArchive
              ? (item) =>
                  setArchiveFlow({
                    target: { type: 'PULL', item },
                    mode: 'success',
                    outcome: 'success',
                  })
              : undefined
          }
          archivingItemId={archiveTarget?.type === 'PULL' ? archivingEntityId : null}
          canArchive={canArchive}
          canTransition={canTransition}
          onTransition={handlePullTransition}
          transitioningItemId={transitioningItemId}
          feedbackByItem={feedbackByItem}
        />
      )}

      <LeadQuickModal
        open={!!quickView}
        target={quickView}
        onClose={() => openQuickView(null)}
        clientType={
          quickView?.type === 'lead'
            ? clientTypeByLead[quickView.entity.id] ?? quickView.entity.clientType
            : undefined
        }
        onClientTypeChange={(leadId, value) => {
          setClientTypeByLead((current) => {
            if (!value) {
              if (!(leadId in current)) {
                return current;
              }
              const next = { ...current };
              delete next[leadId];
              return next;
            }
            return { ...current, [leadId]: value };
          });
        }}
      />
      <PromotionModal
        open={!!promotionLead}
        lead={promotionLead}
        confirmLoading={pushBoard.promoteMutation.isPending}
        onCancel={() => {
          setPromotionLead(null);
          pushBoard.promoteMutation.reset();
        }}
        onConfirm={(values) => {
          if (promotionLead) {
            const leadToPromote = promotionLead;
            pushBoard.promoteLead(
              { lead: leadToPromote, note: values.note },
              {
                onSuccess: (response) => {
                  message.success('Cliente promosso nella pipeline PULL');
                  setPromotionLead(null);
                  setClientTypeByLead((current) => {
                    if (!(leadToPromote.id in current)) {
                      return current;
                    }
                    const next = { ...current };
                    delete next[leadToPromote.id];
                    return next;
                  });
                  queryClient.invalidateQueries({
                    predicate: ({ queryKey }) =>
                      Array.isArray(queryKey) &&
                      queryKey[0] === 'journal' &&
                      queryKey.includes(leadToPromote.contactId),
                  });
                  queryClient.setQueryData<PaginatedContacts | undefined>(['contacts'], (current) => {
                    if (!current) {
                      return current;
                    }
                    return {
                      ...current,
                      items: current.items.map((contact) =>
                        contact.id === leadToPromote.contactId
                          ? {
                              ...contact,
                              isActive: true,
                              tags: response.tags.length ? response.tags : contact.tags,
                            }
                          : contact,
                      ),
                    } satisfies PaginatedContacts;
                  });
                },
                onError: (error) => {
                  message.error(parseErrorMessage(error, 'Impossibile promuovere il lead'));
                },
              },
            );
          }
        }}
      />
      <ArchiveModal
        open={archiveOutcome !== 'success' && !!archiveTarget}
        target={archiveTarget}
        pipelineType={archivePipeline ?? 'PUSH'}
        stageKey={archiveStage ?? 'DEFAULT'}
        outcome={archiveOutcome}
        confirmLoading={archiveMutation.isPending}
        defaultReason={archiveDefaultReason}
        reasonOptions={archiveReasonOptions}
        reasonDisabled={archiveReasonDisabled}
        noteRequired={archiveNoteRequired}
        onCancel={() => {
          setArchiveFlow(null);
          archiveMutation.reset();
        }}
        onConfirm={({ reason, note }) => {
          if (archiveTarget) {
            const normalizedReason =
              archiveOutcome === 'success' ? ('Successfully' as ArchiveReason) : reason;
            archiveMutation.mutate({
              target: archiveTarget,
              reason: normalizedReason,
              note: note ?? undefined,
              mode: archiveMode,
            });
          }
        }}
      />
      <Modal
        open={!!lostTransition}
        title="Motivo chiusura in Perso"
        onCancel={handleLostModalCancel}
        onOk={handleLostModalConfirm}
        okText="Conferma"
        destroyOnClose
      >
        <Form form={lostForm} layout="vertical" preserve={false}>
          <Form.Item
            name="note"
            label="Note"
            rules={[
              { required: true, whitespace: true, message: 'Inserisci una nota' },
              {
                validator: (_, value) =>
                  typeof value === 'string' && value.trim().length > 0
                    ? Promise.resolve()
                    : Promise.reject(new Error('Inserisci una nota')),
              },
            ]}
          >
            <Input.TextArea autoSize={{ minRows: 3, maxRows: 6 }} maxLength={280} showCount allowClear />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default DealsBoardPage;
