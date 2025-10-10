import { useMemo } from 'react';
import { Button, Dropdown, Tooltip, Typography } from 'antd';
import type { MenuProps } from 'antd';
import type { UnifiedPipelineStage } from '../../domain/pipeline/types';
import './ActionMenu.css';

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

  const handleTransition = (targetStageId: string) => {
    if (!targetStageId) {
      return;
    }
    onTransition(targetStageId);
  };

  const isPromoteStage = stage.id === 'ATTIVO';
  const showPromote = onPromote && isPromoteStage;

  return (
    <div className="pipeline-action-menu">
      <div className="pipeline-action-menu__actions">
        <div className="pipeline-action-menu__action">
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
        </div>

        {backwardTransitions.length ? (
          <div className="pipeline-action-menu__action">
            {backwardTransitions.length === 1 ? (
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
            )}
          </div>
        ) : null}

        {onArchive ? (
          <div className="pipeline-action-menu__action">
            <Button danger onClick={onArchive} disabled={Boolean(archiveDisabled)}>
              Archivia
            </Button>
          </div>
        ) : null}

        {onArchiveSuccessful ? (
          <div className="pipeline-action-menu__action">
            <Button onClick={onArchiveSuccessful} disabled={Boolean(archiveSuccessfulDisabled)}>
              Archivia – Successfully
            </Button>
          </div>
        ) : null}

        {showPromote ? (
          <div className="pipeline-action-menu__action">
            <Button onClick={onPromote} disabled={!isPromoteStage || Boolean(promoteDisabled)}>
              Promuovi a PULL
            </Button>
          </div>
        ) : null}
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
    </div>
  );
};
