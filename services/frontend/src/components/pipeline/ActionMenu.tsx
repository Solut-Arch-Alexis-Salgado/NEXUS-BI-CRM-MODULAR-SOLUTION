import { useMemo, useState } from 'react';
import { Button, Dropdown, Select, Space, Tag, Typography } from 'antd';
import type { MenuProps } from 'antd';
import { MoreOutlined } from '@ant-design/icons';
import type { UnifiedPipelineStage } from '../../domain/pipeline/types';
import { ConfirmModal } from '../ConfirmModal';

interface PipelineActionMenuProps {
  stage: UnifiedPipelineStage;
  stageLookup: Record<string, UnifiedPipelineStage>;
  stageOrder: string[];
  entityName: string;
  onTransition: (targetStageId: string) => void;
  transitionInProgress?: boolean;
  onPromote?: () => void;
  onArchive?: () => void;
  promoteDisabled?: boolean;
  archiveDisabled?: boolean;
  feedback?: { type: 'success' | 'error'; message: string };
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
  promoteDisabled,
  archiveDisabled,
  feedback,
}: PipelineActionMenuProps) => {
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [moveTarget, setMoveTarget] = useState<string | null>(null);

  const orderedTransitions = useMemo(() => {
    return stage.allowedTransitions.filter((stageId) => stageOrder.includes(stageId));
  }, [stage.allowedTransitions, stageOrder]);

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

  const openMoveModal = (type: PendingAction['type'], targetStageId: string | null) => {
    if (type === 'MOVE_TO') {
      const defaultTarget = targetStageId ?? moveToOptions[0] ?? null;
      setMoveTarget(defaultTarget);
      setPendingAction({ type, targetStageId: defaultTarget });
      return;
    }
    if (targetStageId) {
      setPendingAction({ type, targetStageId });
    }
  };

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

  const menuItems = useMemo<MenuProps['items']>(() => {
    const items: MenuProps['items'] = [
      {
        key: 'forward',
        label: 'Sposta avanti',
        disabled: !nextStageId || transitionInProgress,
        onClick: () => openMoveModal('FORWARD', nextStageId),
      },
      {
        key: 'backward',
        label: 'Indietro',
        disabled: !previousStageId || transitionInProgress,
        onClick: () => openMoveModal('BACKWARD', previousStageId),
      },
    ];

    if (moveToOptions.length) {
      items.push({ type: 'divider' });
      items.push({
        key: 'move-to',
        label: 'Sposta a…',
        disabled: transitionInProgress,
        onClick: () => openMoveModal('MOVE_TO', moveToOptions[0] ?? null),
      });
    }

    if (onPromote) {
      items.push({ type: 'divider' });
      items.push({
        key: 'promote',
        label: 'Promuovi a PULL',
        disabled: transitionInProgress || promoteDisabled,
        onClick: () => onPromote(),
      });
    }

    if (onArchive) {
      items.push({ type: 'divider' });
      items.push({
        key: 'archive',
        label: 'Archivia',
        disabled: transitionInProgress || archiveDisabled,
        onClick: () => onArchive(),
      });
    }

    return items;
  }, [
    nextStageId,
    previousStageId,
    moveToOptions,
    onPromote,
    onArchive,
    transitionInProgress,
    promoteDisabled,
    archiveDisabled,
  ]);

  const forwardLabel = nextStageId ? getStageLabel(nextStageId, stageLookup) : '';
  const backwardLabel = previousStageId ? getStageLabel(previousStageId, stageLookup) : '';

  return (
    <Space direction="vertical" size={8} style={{ width: '100%' }}>
      <Dropdown menu={{ items: menuItems }} trigger={['click']} disabled={transitionInProgress}>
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
