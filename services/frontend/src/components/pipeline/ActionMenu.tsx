import { useMemo, useState } from 'react';
import { Button, Dropdown, Modal, Select, Typography } from 'antd';
import type { MenuProps } from 'antd';

import type { PipelineTransitionExtras, UnifiedPipelineStage } from '../../domain/pipeline/types';
import { MOVE_REASON_MAP, resolveMoveReasonKey } from '../../domain/pipeline/rules';
import { getArchiveReasons, isSuccessOnly } from '../../domain/pipeline/archive';
import type { Outcome } from '../../domain/pipeline/archive';
import type { ClientType } from '../../types/domain';

import './ActionMenu.css';
import { Form, Input } from 'antd';
import { useEffect } from 'react';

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

  const moveReasonKey = resolveMoveReasonKey(stage.id);
  const moveReasons = MOVE_REASON_MAP[moveReasonKey] ?? MOVE_REASON_MAP.DEFAULT;
  const reasonOptions = moveReasons.map((reason) => ({ value: reason, label: reason }));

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
      if (stage.id === 'NUOVI' && targetStageId === 'QUALIFICATI') {
        const defaultReason = reasonOptions[0]?.value;
        setPendingTransition(targetStageId);
        setQualificationModalOpen(true);
        if (defaultReason) {
          qualificationForm.setFieldsValue({ reason: defaultReason });
        }
        setQualificationValid(Boolean(defaultReason) && Boolean(qualificationForm.getFieldValue('clientType')));
        return;
      }
      const defaultReason = reasonForm.getFieldValue('reason') ?? reasonOptions[0]?.value;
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

  const isPromoteStage = stage.id === 'ATTIVO';
  const showPromote = onPromote && isPromoteStage;

  const pipelineType = stage.pipelineType;
  const stageKey = stage.id;

  const successOnly = isSuccessOnly(pipelineType, stageKey);
  const archiveOutcome: Outcome = successOnly ? 'success' : 'negative';
  const archiveReasons = getArchiveReasons(pipelineType, stageKey, archiveOutcome);
  const canArchiveButton =
    archiveOutcome === 'negative' && archiveReasons.length > 0 && Boolean(onArchive) && !archiveDisabled;

  const canForward = Boolean(primaryForward) && !disableTransitions;
  const canBackward = Boolean(primaryBackward) && !disableTransitions;
  const canArchiveSuccessfully =
    successOnly && Boolean(onArchiveSuccessful) && !archiveSuccessfulDisabled;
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

  const openArchiveModal = (outcome: Outcome = 'negative') => {
    if (!onArchive || archiveDisabled) {
      return;
    }
    onArchive(outcome);
  };

  const handleArchiveSuccessfully = () => {
    if (!onArchiveSuccessful || archiveSuccessfulDisabled) {
      return;
    }
    onArchiveSuccessful();
  };

  const handlePromote = () => {
    if (!onPromote || promoteDisabled) {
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
        {successOnly ? (
          // SUCCESS STAGES (PUSH: ATTIVO, PULL: EVASO)
          canArchiveSuccessfully && (
            <Button
              onClick={handleArchiveSuccessfully}
              data-testid="btn-archive-success"
            >
              Archivia – Successfully
            </Button>
          )
        ) : (
          // NEGATIVE / INTERMEDIATE STAGES
          canArchiveButton && (
            <Button
              danger
              onClick={() => openArchiveModal('negative')}
              data-testid="btn-archive-open"
            >
              Archivia
            </Button>
          )
        )}

        {/* --- SAFETY FALLBACK: forza "Archivia" se il primario non è disponibile --- */}
        {!successOnly && !canArchiveButton && (
          <Button
            onClick={() => openArchiveModal('negative')}
            data-testid="btn-archive-fallback"
          >
            Archivia
          </Button>
        )}

        {/* --- PROMOZIONE (se previsto) --- */}
        {canPromote && (
          <Button onClick={handlePromote}>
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
