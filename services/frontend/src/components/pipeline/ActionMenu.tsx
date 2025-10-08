import { useMemo } from 'react';
import { Button, Dropdown, Space, Tooltip, Typography } from 'antd';
import type { MenuProps } from 'antd';
import type { UnifiedPipelineStage } from '../../domain/pipeline/types';

interface PipelineActionMenuProps {
  stage: UnifiedPipelineStage;
  stageLookup: Record<string, UnifiedPipelineStage>;
  stageOrder: string[];
  entityName: string;
  onTransition: (targetStageId: string) => void;
  transitionInProgress?: boolean;
  onArchive?: () => void;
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

  const forwardDescription = forwardTransitions.length
    ? forwardTransitions.map((stageId) => resolveStageLabel(stageId, stageLookup)).join(' · ')
    : undefined;

  const backwardDescription = backwardTransitions.length
    ? backwardTransitions.map((stageId) => resolveStageLabel(stageId, stageLookup)).join(' · ')
    : undefined;

  const handleTransition = (targetStageId: string) => {
    if (!targetStageId) {
      return;
    }
    onTransition(targetStageId);
  };

  return (
    <Space direction="vertical" size={12} style={{ width: '100%' }}>
      <Space wrap size={8}>
        {forwardTransitions.length ? (
          forwardTransitions.length === 1 ? (
            <Tooltip
              title={disableTransitions ? 'Attendi il completamento dell\'azione corrente.' : undefined}
            >
              <Button
                type="primary"
                onClick={() => primaryForward && handleTransition(primaryForward)}
                disabled={disableTransitions}
              >
                Sposta avanti
              </Button>
            </Tooltip>
          ) : (
            <Dropdown
              menu={{
                items: forwardMenu,
                onClick: ({ key }) => handleTransition(key as string),
              }}
              trigger={['click']}
              disabled={disableTransitions}
            >
              <Button type="primary">Sposta avanti</Button>
            </Dropdown>
          )
        ) : (
          <Tooltip title="Nessuna transizione disponibile per questo stage.">
            <Button disabled>Sposta avanti</Button>
          </Tooltip>
        )}

        {backwardTransitions.length ? (
          backwardTransitions.length === 1 ? (
            <Tooltip
              title={disableTransitions ? 'Attendi il completamento dell\'azione corrente.' : undefined}
            >
              <Button
                onClick={() => primaryBackward && handleTransition(primaryBackward)}
                disabled={disableTransitions}
              >
                Sposta indietro
              </Button>
            </Tooltip>
          ) : (
            <Dropdown
              menu={{
                items: backwardMenu,
                onClick: ({ key }) => handleTransition(key as string),
              }}
              trigger={['click']}
              disabled={disableTransitions}
            >
              <Button>Sposta indietro</Button>
            </Dropdown>
          )
        ) : null}

        {onArchive ? (
          <Button danger onClick={onArchive} disabled={Boolean(archiveDisabled)}>
            Archivia
          </Button>
        ) : null}

        {onArchiveSuccessful ? (
          <Button onClick={onArchiveSuccessful} disabled={Boolean(archiveSuccessfulDisabled)}>
            Archivia – Successfully
          </Button>
        ) : null}

        {onPromote ? (
          <Button onClick={onPromote} disabled={Boolean(promoteDisabled)}>
            Promuovi a PULL
          </Button>
        ) : null}
      </Space>

      {forwardDescription ? (
        <Typography.Text type="secondary">{`Prossime fasi: ${forwardDescription}`}</Typography.Text>
      ) : null}
      {backwardDescription ? (
        <Typography.Text type="secondary">Eccezioni: {backwardDescription}</Typography.Text>
      ) : null}

      {feedback?.type === 'error' ? (
        <Typography.Text type="danger">{feedback.message}</Typography.Text>
      ) : null}
      {feedback?.type === 'success' ? (
        <Typography.Text type="success">{feedback.message}</Typography.Text>
      ) : null}
    </Space>
  );
};
