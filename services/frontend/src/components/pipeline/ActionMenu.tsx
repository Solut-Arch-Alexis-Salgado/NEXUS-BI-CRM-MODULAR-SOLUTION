import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button, Dropdown, Modal, Select, Typography } from 'antd';
import type { MenuProps } from 'antd';

import type { PipelineTransitionExtras, UnifiedPipelineStage } from '../../domain/pipeline/types';
import { getMoveReasons } from '../../domain/pipeline/rules';
import { getArchiveReasons, isSuccessOnly } from '../../domain/pipeline/archive';
import type { Outcome } from '../../domain/pipeline/archive';
import type { ClientType } from '../../types/domain';
import './ActionMenu.css';
import { Form, Input } from 'antd';

console.debug('[ActionMenu] mounted');

interface PipelineActionMenuProps {
  stage: UnifiedPipelineStage;
  stageLookup: Record<string, UnifiedPipelineStage>;
  stageOrder: string[];
  entityName: string;
  onTransition: (targetStageId: string, extras?: PipelineTransitionExtras) => void;
  transitionInProgress?: boolean;
  onArchive?: (outcome: 'success' | 'negative') => void;
  onArchiveSuccessful?: () => void;
  archiveDisabled?: boolean;
  archiveSuccessfulDisabled?: boolean;
  onPromote?: () => void;
  promoteDisabled?: boolean;
  canTransition?: boolean;
  feedback?: { type: 'success' | 'error'; message: string };
}

const resolveStageLabel = (stageId: string, lookup: Record<string, UnifiedPipelineStage>): string =>
  lookup[stageId]?.name ?? stageId;

const sortTransitionsByOrder = (transitions: string[], order: string[]): string[] => {
  return [...transitions].sort((a, b) => order.indexOf(a) - order.indexOf(b));
};

export const PipelineActionMenu = ({
  stage,
  stageLookup,
  stageOrder,
  entityName: _entityName,
  onTransition,
  transitionInProgress,
  onArchive,
  onArchiveSuccessful,
  archiveDisabled,
  archiveSuccessfulDisabled,
  onPromote,
  promoteDisabled,
  canTransition = true,
  feedback,
}: PipelineActionMenuProps) => {
  const orderedTransitions = useMemo(
    () => sortTransitionsByOrder(stage.allowedTransitions, stageOrder),
    [stage.allowedTransitions, stageOrder],
  );

  const [reasonForm] = Form.useForm<{ reason: string; note?: string }>();
  const [qualificationForm] = Form.useForm<{ clientType: ClientType; reason: string; note?: string }>();
  const [pendingTransition, setPendingTransition] = useState<string | null>(null);
  const [reasonModalOpen, setReasonModalOpen] = useState(false);
  const [qualificationModalOpen, setQualificationModalOpen] = useState(false);
  const [qualificationValid, setQualificationValid] = useState(false);

  void _entityName;

  // ANCHOR: UI_RULES_NUOVI_LEAD_BEGIN
  // Assumi che loadPipelineRulesFromBackend sia chiamato a bootstrap (es. App.tsx o Layout)
  const advanceReasons = (globalThis as any).__PIPELINE_ADVANCE_REASONS__ ?? {};
  const reasonsNuoviLead: string[] =
    advanceReasons.NUOVI_LEAD
    ?? advanceReasons['NUOVI'] // compat se BE restituisce alias legacy (poco probabile)
    ?? ['Lead qualificato', 'Dati di contatto confermati']; // fallback sicuro
  // usare reasonsNuoviLead nel modal "Qualifica lead"
  // ANCHOR: UI_RULES_NUOVI_LEAD_END

  const nuoviLeadAdvanceReasons = useMemo(
    () =>
      reasonsNuoviLead
        .map((reason) => (typeof reason === 'string' ? reason.trim() : ''))
        .filter((reason): reason is string => Boolean(reason)),
    [reasonsNuoviLead],
  );

  const currentIndex = useMemo(() => stageOrder.indexOf(stage.id), [stage.id, stageOrder]);

  const { forwardTransitions, backwardTransitions } = useMemo(() => {
    const forward: string[] = [];
    const backward: string[] = [];
    orderedTransitions.forEach((stageId) => {
      const targetIndex = stageOrder.indexOf(stageId);
      if (targetIndex === -1) {
        return;
      }
      if (targetIndex > currentIndex) {
        forward.push(stageId);
        return;
      }
      if (targetIndex < currentIndex) {
        backward.push(stageId);
      }
    });
    return { forwardTransitions: forward, backwardTransitions: backward };
  }, [currentIndex, orderedTransitions, stageOrder]);

  const primaryForward = forwardTransitions[0] ?? null;
  const primaryBackward = backwardTransitions[0] ?? null;

  const disableTransitions = Boolean(transitionInProgress) || !canTransition;

  const forwardMenu: MenuProps['items'] = forwardTransitions.map((stageId) => ({
    key: stageId,
    label: resolveStageLabel(stageId, stageLookup),
  }));

  const backwardMenu: MenuProps['items'] = backwardTransitions.map((stageId) => ({
    key: stageId,
    label: resolveStageLabel(stageId, stageLookup),
  }));

  const buildReasonOptions = useCallback(
    (targetStageId?: string) => {
      if (stage.pipelineType === 'PUSH' && stage.id === 'NUOVI' && nuoviLeadAdvanceReasons.length) {
        return nuoviLeadAdvanceReasons.map((reason) => ({ value: reason, label: reason }));
      }
      return getMoveReasons(stage.id, targetStageId).map((reason) => ({ value: reason, label: reason }));
    },
    [nuoviLeadAdvanceReasons, stage.id, stage.pipelineType],
  );
  const [reasonOptions, setReasonOptions] = useState(() => buildReasonOptions());
  useEffect(() => {
    setReasonOptions(buildReasonOptions());
  }, [buildReasonOptions]);

  const submitTransition = (targetStageId: string, extras?: PipelineTransitionExtras) => {
    if (!targetStageId) {
      return;
    }
    onTransition(targetStageId, extras);
  };

  const initiateTransition = (targetStageId: string) => {
    if (!targetStageId) {
      return;
    }
    if (stage.pipelineType === 'PUSH') {
      const nextReasonOptions = buildReasonOptions(targetStageId);
      setReasonOptions(nextReasonOptions);

      if (stage.id === 'NUOVI' && targetStageId === 'QUALIFICATI') {
        const defaultReason = nextReasonOptions[0]?.value;
        setPendingTransition(targetStageId);
        setQualificationModalOpen(true);
        if (defaultReason) {
          qualificationForm.setFieldsValue({ reason: defaultReason });
        }
        setQualificationValid(Boolean(defaultReason) && Boolean(qualificationForm.getFieldValue('clientType')));
        return;
      }
      const defaultReason = reasonForm.getFieldValue('reason') ?? nextReasonOptions[0]?.value;
      if (defaultReason) {
        reasonForm.setFieldsValue({ reason: defaultReason });
      }
      setPendingTransition(targetStageId);
      setReasonModalOpen(true);
      return;
    }
    submitTransition(targetStageId);
  };

  const handleReasonModalCancel = () => {
    setReasonModalOpen(false);
    setPendingTransition(null);
    reasonForm.resetFields();
  };

  const resetQualificationModal = () => {
    setQualificationModalOpen(false);
    setPendingTransition(null);
    setQualificationValid(false);
    qualificationForm.resetFields();
  };

  const handleReasonModalConfirm = async () => {
    if (!pendingTransition) {
      return;
    }
    try {
      const values = await reasonForm.validateFields();
      const extras: PipelineTransitionExtras = {
        reason: values.reason,
        note: values.note?.trim() ? values.note.trim() : undefined,
      };
      submitTransition(pendingTransition, extras);
      setReasonModalOpen(false);
      setPendingTransition(null);
      reasonForm.resetFields();
    } catch {
      // validation handled by the form
    }
  };

  const handleQualificationConfirm = async () => {
    if (!pendingTransition) {
      return;
    }
    try {
      const values = await qualificationForm.validateFields();
      const extras: PipelineTransitionExtras = {
        reason: values.reason,
        clientType: values.clientType,
        note: values.note?.trim() ? values.note.trim() : undefined,
      };
      submitTransition(pendingTransition, extras);
      resetQualificationModal();
    } catch {
      // handled by form validation
    }
  };

  useEffect(() => {
    if (!reasonModalOpen) {
      return;
    }
    const currentReason = reasonForm.getFieldValue('reason');
    if (!currentReason && reasonOptions[0]) {
      reasonForm.setFieldsValue({ reason: reasonOptions[0].value });
    }
  }, [reasonForm, reasonModalOpen, reasonOptions]);

  useEffect(() => {
    if (!qualificationModalOpen) {
      return;
    }
    const values = qualificationForm.getFieldsValue();
    const nextReason = values.reason ?? reasonOptions[0]?.value;
    if (!values.reason && nextReason) {
      qualificationForm.setFieldsValue({ ...values, reason: nextReason });
    }
    setQualificationValid(Boolean(nextReason) && Boolean(values.clientType));
  }, [qualificationForm, qualificationModalOpen, reasonOptions]);

  useEffect(() => {
    setReasonOptions(buildReasonOptions());
  }, [buildReasonOptions]);

  const isPromoteStage = stage.id === 'ATTIVO';
  const showPromote = onPromote && isPromoteStage;

  const pipelineType = stage.pipelineType;
  const stageKey = stage.id;

  const successOnly = isSuccessOnly(pipelineType, stageKey);
  const outcome: Outcome = successOnly ? 'success' : 'negative';
  const reasons = getArchiveReasons(pipelineType, stageKey, outcome);
  const negativeReasons = successOnly ? [] : reasons.length > 0 ? reasons : ['Altro'];

  const handleArchiveSuccessfully = () => {
    if (!successOnly || !onArchiveSuccessful || archiveSuccessfulDisabled) {
      return;
    }
    onArchiveSuccessful();
  };

  const openArchiveModal = (desiredOutcome: Outcome) => {
    if (!onArchive || archiveDisabled) {
      return;
    }
    onArchive(desiredOutcome);
  };

  const canForward = Boolean(primaryForward) && !disableTransitions;
  const canBackward = Boolean(primaryBackward) && !disableTransitions;
  const canPromote = Boolean(showPromote) && !promoteDisabled;

  const onForward = () => {
    if (!primaryForward || disableTransitions) {
      return;
    }
    initiateTransition(primaryForward);
  };

  const onBackward = () => {
    if (!primaryBackward || disableTransitions) {
      return;
    }
    submitTransition(primaryBackward);
  };

  const handlePromote = () => {
    if (!onPromote || promoteDisabled || !isPromoteStage) {
      return;
    }
    onPromote();
  };

  return (
    <div className="pipeline-action-menu">
      <div className="action-buttons">
        {canForward && (
          forwardTransitions.length > 1 ? (
            <Dropdown
              menu={{
                items: forwardMenu,
                onClick: ({ key }) => initiateTransition(key as string),
              }}
              trigger={['click']}
            >
              <Button type="primary">Sposta avanti</Button>
            </Dropdown>
          ) : (
            <Button type="primary" onClick={onForward}>
              Sposta avanti
            </Button>
          )
        )}

        {canBackward && (
          backwardTransitions.length > 1 ? (
            <Dropdown
              menu={{
                items: backwardMenu,
                onClick: ({ key }) => submitTransition(key as string),
              }}
              trigger={['click']}
            >
              <Button>Sposta indietro</Button>
            </Dropdown>
          ) : (
            <Button onClick={onBackward}>Sposta indietro</Button>
          )
        )}

        {/* --- ARCHIVIAZIONE (Mutua esclusione) --- */}
        {successOnly && onArchiveSuccessful && !archiveSuccessfulDisabled ? (
          <Button onClick={handleArchiveSuccessfully} data-testid="btn-archive-success">
            Archivia – Successfully
          </Button>
        ) : null}

        {!successOnly && onArchive && !archiveDisabled ? (
          <Button
            danger
            onClick={() => openArchiveModal('negative')}
            data-testid="btn-archive-open"
            data-reasons-count={negativeReasons.length}
          >
            Archivia
          </Button>
        ) : null}

        {/* --- PROMOZIONE (se previsto) --- */}
        {canPromote && (
          <Button onClick={handlePromote} data-testid="btn-promote-to-pull">
            Promuovi a PULL
          </Button>
        )}
      </div>

      {feedback?.type === 'error' ? (
        <Typography.Text type="danger" className="pipeline-action-menu__feedback">
          {feedback.message}
        </Typography.Text>
      ) : null}
      {feedback?.type === 'success' ? (
        <Typography.Text type="success" className="pipeline-action-menu__feedback">
          {feedback.message}
        </Typography.Text>
      ) : null}
      <Modal
        open={reasonModalOpen}
        title="Motivazione avanzamento"
        onCancel={handleReasonModalCancel}
        onOk={handleReasonModalConfirm}
        okText="Conferma"
        destroyOnClose
      >
        <Form form={reasonForm} layout="vertical" preserve={false}>
          <Form.Item
            name="reason"
            label="Motivazione"
            rules={[{ required: true, message: 'Seleziona una motivazione' }]}
          >
            <Select
              placeholder="Seleziona la motivazione"
              options={reasonOptions}
              showSearch
              optionFilterProp="label"
            />
          </Form.Item>
          <Form.Item name="note" label="Nota (opzionale)">
            <Input.TextArea
              autoSize={{ minRows: 3, maxRows: 6 }}
              maxLength={280}
              showCount
              allowClear
            />
          </Form.Item>
        </Form>
      </Modal>
      <Modal
        open={qualificationModalOpen}
        title="Qualifica lead"
        onCancel={resetQualificationModal}
        onOk={handleQualificationConfirm}
        okText="Conferma"
        okButtonProps={{ disabled: !qualificationValid }}
        destroyOnClose
      >
        <Form
          form={qualificationForm}
          layout="vertical"
          preserve={false}
          onValuesChange={() => {
            const values = qualificationForm.getFieldsValue();
            setQualificationValid(Boolean(values.clientType) && Boolean(values.reason));
          }}
        >
          <Form.Item
            name="clientType"
            label="Tipo cliente"
            rules={[{ required: true, message: 'Seleziona il tipo cliente' }]}
          >
            <Select<ClientType>
              placeholder="Seleziona il tipo di cliente"
              options={[
                { label: 'Tabaccheria', value: 'Tabaccheria' },
                { label: 'Negoziante', value: 'Negoziante' },
                { label: 'Distributore', value: 'Distributore' },
                { label: 'Corporate', value: 'Corporate' },
              ]}
              showSearch
              optionFilterProp="label"
            />
          </Form.Item>
          <Form.Item
            name="reason"
            label="Motivazione"
            rules={[{ required: true, message: 'Seleziona una motivazione' }]}
          >
            <Select
              placeholder="Seleziona la motivazione"
              options={reasonOptions}
              showSearch
              optionFilterProp="label"
            />
          </Form.Item>
          <Form.Item name="note" label="Nota (opzionale)">
            <Input.TextArea autoSize={{ minRows: 3, maxRows: 6 }} maxLength={280} showCount allowClear />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};
