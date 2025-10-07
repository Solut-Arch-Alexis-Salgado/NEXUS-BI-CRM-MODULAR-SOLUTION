import { useCallback, useMemo, useState } from 'react';
import { Button, Dropdown, Select, Space, Tag, Tooltip, Typography } from 'antd';
import type { MenuProps } from 'antd';
import { MoreOutlined } from '@ant-design/icons';
import type { UnifiedPipelineStage } from '../../domain/pipeline/types';
import { ConfirmModal } from '../ConfirmModal';
import { canTransition as resolveCanTransition } from '../../context/permissions';

interface PipelineActionMenuProps {
  stage: UnifiedPipelineStage;
  stageLookup: Record<string, UnifiedPipelineStage>;
  stageOrder: string[];
  entityName: string;
  onTransition: (targetStageId: string) => void;
  transitionInProgress?: boolean;
  onPromote?: () => void;
  onArchive?: () => void;
  onArchiveSuccessful?: () => void;
  promoteDisabled?: boolean;
  archiveDisabled?: boolean;
  archiveSuccessfulDisabled?: boolean;
  feedback?: { type: 'success' | 'error'; message: string };
  canTransition?: boolean;
}

type PendingAction =
  | { type: 'FORWARD'; targetStageId: string }
  | { type: 'BACKWARD'; targetStageId: string }
  | { type: 'MOVE_TO'; targetStageId: string | null };

const getStageLabel = (stageId: string, lookup: Record<string, UnifiedPipelineStage>) =>
  lookup[stageId]?.name ?? stageId;

export const PipelineActionMenu = ({
  stage,
  stageLookup,
  stageOrder,
  entityName,
  onTransition,
  transitionInProgress,
  onPromote,
  onArchive,
  onArchiveSuccessful,
  promoteDisabled,
  archiveDisabled,
  archiveSuccessfulDisabled,
  feedback,
  canTransition = resolveCanTransition(),
}: PipelineActionMenuProps) => {
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [moveTarget, setMoveTarget] = useState<string | null>(null);

  const orderedTransitions = useMemo(() => {
    return stage.allowedTransitions.filter((stageId) => stageOrder.includes(stageId));
  }, [stage.allowedTransitions, stageOrder]);

  const transitionsAvailable = orderedTransitions.length > 0;
  const hasAlternativeActions = Boolean(onPromote) || Boolean(onArchive) || Boolean(onArchiveSuccessful);

  const currentIndex = useMemo(() => stageOrder.indexOf(stage.id), [stage.id, stageOrder]);

  const nextStageId = useMemo(() => {
    return orderedTransitions.find((stageId) => stageOrder.indexOf(stageId) > currentIndex) ?? null;
  }, [orderedTransitions, currentIndex, stageOrder]);

  const previousStageId = useMemo(() => {
    return (
      [...orderedTransitions]
        .reverse()
        .find((stageId) => stageOrder.indexOf(stageId) < currentIndex) ?? null
    );
  }, [orderedTransitions, currentIndex, stageOrder]);

  const moveToOptions = useMemo(() => {
    return orderedTransitions.filter(
      (stageId) => stageId !== nextStageId && stageId !== previousStageId,
    );
  }, [orderedTransitions, nextStageId, previousStageId]);

  const openMoveModal = useCallback(
    (type: PendingAction['type'], targetStageId: string | null) => {
      if (type === 'MOVE_TO') {
        const defaultTarget = targetStageId ?? moveToOptions[0] ?? null;
        setMoveTarget(defaultTarget);
        setPendingAction({ type, targetStageId: defaultTarget });
        return;
      }
      if (targetStageId) {
        setPendingAction({ type, targetStageId });
      }
    },
    [moveToOptions],
  );

  const closeModal = () => {
    setPendingAction(null);
    setMoveTarget(null);
  };

  const handleConfirm = () => {
    if (!pendingAction) {
      return;
    }
    if (pendingAction.type === 'MOVE_TO') {
      if (!moveTarget) {
        return;
      }
      onTransition(moveTarget);
    } else {
      onTransition(pendingAction.targetStageId);
    }
    closeModal();
  };

  const basePermissionTooltip = useMemo(() => {
    if (orderedTransitions.length === 0) {
      return 'Nessuna transizione disponibile per questo stage.';
    }
    return undefined;
  }, [orderedTransitions.length]);

  const dropdownDisabled = Boolean(transitionInProgress) || (!transitionsAvailable && !hasAlternativeActions);

  const renderWithTooltip = useCallback((label: string, disabled: boolean, tooltip?: string) => {
    if (!disabled || !tooltip) {
      return label;
    }
    return (
      <Tooltip title={tooltip}>
        <span>{label}</span>
      </Tooltip>
    );
  }, []);

  const menuItems = useMemo<MenuProps['items']>(() => {
    const items: MenuProps['items'] = [
      {
        key: 'forward',
        label: renderWithTooltip(
          'Sposta avanti',
          !nextStageId || !canTransition || Boolean(transitionInProgress),
          !transitionInProgress && !nextStageId
            ? basePermissionTooltip ?? 'Non sono disponibili stage successivi.'
            : basePermissionTooltip,
        ),
        disabled: !nextStageId || !canTransition || Boolean(transitionInProgress),
        onClick: () => openMoveModal('FORWARD', nextStageId),
      },
      {
        key: 'backward',
        label: renderWithTooltip(
          'Indietro',
          !previousStageId || !canTransition || Boolean(transitionInProgress),
          !transitionInProgress && !previousStageId
            ? basePermissionTooltip ?? 'Non sono disponibili stage precedenti.'
            : basePermissionTooltip,
        ),
        disabled: !previousStageId || !canTransition || Boolean(transitionInProgress),
        onClick: () => openMoveModal('BACKWARD', previousStageId),
      },
    ];

    if (moveToOptions.length) {
      items.push({ type: 'divider' });
      items.push({
        key: 'move-to',
        label: renderWithTooltip(
          'Sposta a…',
          Boolean(transitionInProgress) || !canTransition,
          !transitionInProgress ? basePermissionTooltip : undefined,
        ),
        disabled: Boolean(transitionInProgress) || !canTransition,
        onClick: () => openMoveModal('MOVE_TO', moveToOptions[0] ?? null),
      });
    }

    if (onPromote) {
      items.push({ type: 'divider' });
      items.push({
        key: 'promote',
        label: renderWithTooltip(
          'Promuovi a PULL',
          Boolean(transitionInProgress) || Boolean(promoteDisabled),
          transitionInProgress
            ? 'Attendi il completamento della transizione in corso.'
            : promoteDisabled
              ? 'Promozione non disponibile in questo momento.'
              : undefined,
        ),
        disabled: Boolean(transitionInProgress) || Boolean(promoteDisabled),
        onClick: () => onPromote(),
      });
    }

    if (onArchive) {
      items.push({ type: 'divider' });
      items.push({
        key: 'archive',
        label: renderWithTooltip(
          'Archivia',
          Boolean(transitionInProgress) || Boolean(archiveDisabled),
          transitionInProgress
            ? 'Attendi il completamento della transizione in corso.'
            : archiveDisabled
              ? 'Archiviazione non disponibile in questo momento.'
              : undefined,
        ),
        disabled: Boolean(transitionInProgress) || Boolean(archiveDisabled),
        onClick: () => onArchive(),
      });
    }

    if (onArchiveSuccessful) {
      items.push({ type: 'divider' });
      items.push({
        key: 'archive-success',
        label: renderWithTooltip(
          'Archivia – Successfully',
          Boolean(transitionInProgress) || Boolean(archiveSuccessfulDisabled),
          transitionInProgress
            ? 'Attendi il completamento della transizione in corso.'
            : archiveSuccessfulDisabled
              ? 'Archiviazione non disponibile in questo momento.'
              : undefined,
        ),
        disabled: Boolean(transitionInProgress) || Boolean(archiveSuccessfulDisabled),
        onClick: () => onArchiveSuccessful(),
      });
    }

    return items;
  }, [
    nextStageId,
    previousStageId,
    moveToOptions,
    onPromote,
    onArchive,
    onArchiveSuccessful,
    transitionInProgress,
    promoteDisabled,
    archiveDisabled,
    archiveSuccessfulDisabled,
    canTransition,
    basePermissionTooltip,
    renderWithTooltip,
    openMoveModal,
  ]);

  const forwardLabel = nextStageId ? getStageLabel(nextStageId, stageLookup) : '';
  const backwardLabel = previousStageId ? getStageLabel(previousStageId, stageLookup) : '';

  return (
    <Space direction="vertical" size={8} style={{ width: '100%' }}>
      <Dropdown menu={{ items: menuItems }} trigger={['click']} disabled={dropdownDisabled}>
        <Button icon={<MoreOutlined />} block>
          Azioni
        </Button>
      </Dropdown>
      {feedback?.type === 'error' ? (
        <Typography.Text type="danger">{feedback.message}</Typography.Text>
      ) : null}
      <ConfirmModal
        open={Boolean(pendingAction) && pendingAction?.type !== 'MOVE_TO'}
        title="Conferma transizione"
        description={
          pendingAction?.type === 'FORWARD'
            ? `Confermi di spostare "${entityName}" in "${forwardLabel}"?`
            : `Confermi di spostare "${entityName}" in "${backwardLabel}"?`
        }
        okText="Conferma"
        onConfirm={handleConfirm}
        onCancel={closeModal}
        confirmLoading={transitionInProgress}
      />
      <ConfirmModal
        open={pendingAction?.type === 'MOVE_TO'}
        title="Sposta a uno stage specifico"
        okText="Sposta"
        onConfirm={handleConfirm}
        onCancel={closeModal}
        confirmLoading={transitionInProgress}
      >
        <Space direction="vertical" size={8} style={{ width: '100%' }}>
          <Typography.Text>Scegli lo stage di destinazione per "{entityName}".</Typography.Text>
          <Select
            value={moveTarget ?? undefined}
            onChange={(value) => {
              setMoveTarget(value);
              setPendingAction({ type: 'MOVE_TO', targetStageId: value });
            }}
            options={moveToOptions.map((stageId) => ({
              value: stageId,
              label: getStageLabel(stageId, stageLookup),
            }))}
            style={{ width: '100%' }}
          />
        </Space>
      </ConfirmModal>
      {feedback?.type === 'success' ? (
        <Tag color="green">{feedback.message}</Tag>
      ) : null}
    </Space>
  );
};
