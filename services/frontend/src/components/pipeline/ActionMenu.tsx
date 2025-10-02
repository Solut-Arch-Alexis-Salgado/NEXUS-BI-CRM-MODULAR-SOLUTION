import { useMemo, useState } from 'react';
import { EllipsisOutlined } from '@ant-design/icons';
import type { MenuProps } from 'antd';
import { App as AntApp, Button, Dropdown } from 'antd';
import { useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import type { PipelineType } from '../../types';
import { ConfirmModal } from '../common/ConfirmModal';
import { archiveContact, promote, transition } from '../../lib/api/pipeline';
import { usePermissions } from '../../state/permissions';
import type { UnifiedPipelineStageConfig } from '../../domain/pipeline/types';
import { getUnifiedStageName } from '../../domain/pipeline/types';
import { getAllowedTransitions } from '../../domain/pipeline/getAllowedTransitions';

interface ActionMenuProps {
  entityId: string;
  entityName: string;
  contactId: string;
  currentStageId: string;
  pipelineType: PipelineType;
  stageConfig: UnifiedPipelineStageConfig;
  canArchiveOverride?: boolean;
  onTransitionSuccess?: (entityId: string, stageId: string) => void;
}

type ModalState =
  | { kind: 'transition'; targetStageId: string }
  | { kind: 'promote' }
  | { kind: 'archive'; mode: 'immediate' | 'request' };

const mapErrorMessage = (error: unknown) => {
  if (isAxiosError(error)) {
    const status = error.response?.status;
    if (status === 409) {
      return 'Contatto già presente nella pipeline target.';
    }
    if (status === 422) {
      return 'Vincolo di integrità violato.';
    }
    if (status === 403) {
      return 'Permessi insufficienti per l’azione richiesta.';
    }
    const detail = (error.response?.data as { detail?: string } | undefined)?.detail;
    if (detail) {
      return detail;
    }
  }
  if (error instanceof Error) {
    return error.message;
  }
  return 'Operazione non riuscita.';
};

const filterLeadsQuery = (queryKey: unknown) =>
  Array.isArray(queryKey) && queryKey[0] === 'leads';

const sortByOrder = (order: string[]) => (a: string, b: string) => order.indexOf(a) - order.indexOf(b);

export const ActionMenu = ({
  entityId,
  entityName,
  contactId,
  currentStageId,
  pipelineType,
  stageConfig,
  canArchiveOverride = true,
  onTransitionSuccess,
}: ActionMenuProps) => {
  const { message } = AntApp.useApp();
  const queryClient = useQueryClient();
  const {
    canPromote,
    canArchiveImmediate,
    canArchiveRequest,
    canTransitionForward,
    canTransitionBackward,
    isLoading: permissionsLoading,
  } = usePermissions();
  const [modalState, setModalState] = useState<ModalState | null>(null);

  const orderedStageIds = useMemo(() => {
    if (!stageConfig.order.length) {
      return [currentStageId];
    }
    return stageConfig.order;
  }, [currentStageId, stageConfig.order]);

  const currentIndex = useMemo(
    () => orderedStageIds.findIndex((stage) => stage === currentStageId),
    [currentStageId, orderedStageIds],
  );

  const nextStageId = currentIndex >= 0 ? orderedStageIds[currentIndex + 1] : undefined;
  const previousStageId = currentIndex > 0 ? orderedStageIds[currentIndex - 1] : undefined;

  const allowedTransitions = useMemo(
    () => new Set(getAllowedTransitions(stageConfig, currentStageId)),
    [currentStageId, stageConfig],
  );

  const moveToOptions = useMemo(() => {
    const available = Array.from(allowedTransitions)
      .filter((stageId) => stageId !== currentStageId && stageConfig.stages[stageId])
      .sort(sortByOrder(orderedStageIds));
    return available.map((stageId) => ({
      key: `move_to:${stageId}`,
      label: stageConfig.stages[stageId]?.name ?? stageId,
    }));
  }, [allowedTransitions, currentStageId, orderedStageIds, stageConfig.stages]);

  const archiveLabel = canArchiveImmediate
    ? 'Archivia'
    : canArchiveRequest
      ? 'Invia richiesta di archiviazione'
      : 'Archivia';

  const items = useMemo<MenuProps['items']>(() => {
    const isReady = !permissionsLoading;
    const canMoveForward =
      isReady &&
      Boolean(nextStageId) &&
      nextStageId !== undefined &&
      allowedTransitions.has(nextStageId) &&
      canTransitionForward;
    const canMoveBackward =
      isReady &&
      Boolean(previousStageId) &&
      previousStageId !== undefined &&
      allowedTransitions.has(previousStageId) &&
      canTransitionBackward;
    const canShowMoveTo =
      isReady && (canTransitionForward || canTransitionBackward) && moveToOptions.length > 0;
    const canPromoteLead = isReady && canPromote;
    const canArchiveAction =
      isReady && canArchiveOverride && (canArchiveImmediate || canArchiveRequest);

    const menuItems: MenuProps['items'] = [
      {
        key: 'move_forward',
        label: 'Sposta avanti',
        disabled: !canMoveForward,
      },
      {
        key: 'move_backward',
        label: 'Sposta indietro',
        disabled: !canMoveBackward,
      },
      moveToOptions.length
        ? {
            key: 'move_to',
            label: 'Sposta a…',
            disabled: !canShowMoveTo,
            children: moveToOptions,
          }
        : null,
      pipelineType === 'PUSH' && currentStageId === 'CONFERMA'
        ? {
            key: 'promote',
            label: 'Promuovi a PULL',
            disabled: !canPromoteLead,
          }
        : null,
      {
        key: 'archive',
        label: archiveLabel,
        disabled: !canArchiveAction,
      },
    ];

    return menuItems.filter(Boolean) as MenuProps['items'];
  }, [
    allowedTransitions,
    archiveLabel,
    canArchiveImmediate,
    canArchiveOverride,
    canArchiveRequest,
    canPromote,
    canTransitionBackward,
    canTransitionForward,
    currentStageId,
    moveToOptions,
    nextStageId,
    pipelineType,
    permissionsLoading,
    previousStageId,
  ]);

  const refreshPipelineData = async () => {
    const tasks = [
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'summary', pipelineType] }),
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'metrics', pipelineType] }),
    ];
    if (pipelineType === 'PUSH') {
      tasks.push(
        queryClient.invalidateQueries({ predicate: ({ queryKey }) => filterLeadsQuery(queryKey) }),
      );
    } else {
      tasks.push(queryClient.invalidateQueries({ queryKey: ['pipeline', 'items', pipelineType] }));
    }

    await Promise.all(tasks);
  };

  const handleTransitionConfirm = async (note: string, targetStageId: string) => {
    try {
      await transition({
        contactId,
        pipelineType,
        toStage: targetStageId,
        note: note || undefined,
      });
      await refreshPipelineData();
      onTransitionSuccess?.(entityId, targetStageId);
      setModalState(null);
    } catch (error) {
      throw new Error(mapErrorMessage(error));
    }
  };

  const handlePromoteConfirm = async (note: string) => {
    try {
      await promote({ contactId, note: note || undefined });
      await refreshPipelineData();
      message.success('Operazione completata');
      setModalState(null);
    } catch (error) {
      throw new Error(mapErrorMessage(error));
    }
  };

  const handleArchiveConfirm = async (reason: string) => {
    try {
      await archiveContact({ contactId, reason });
      await refreshPipelineData();
      message.success('Operazione completata');
      setModalState(null);
    } catch (error) {
      throw new Error(mapErrorMessage(error));
    }
  };

  const handleMenuClick: MenuProps['onClick'] = ({ key, domEvent }) => {
    domEvent.stopPropagation();
    if (permissionsLoading) {
      return;
    }

    if (key === 'move_forward' && nextStageId && allowedTransitions.has(nextStageId)) {
      setModalState({ kind: 'transition', targetStageId: nextStageId });
      return;
    }
    if (key === 'move_backward' && previousStageId && allowedTransitions.has(previousStageId)) {
      setModalState({ kind: 'transition', targetStageId: previousStageId });
      return;
    }
    if (
      key === 'promote' &&
      pipelineType === 'PUSH' &&
      currentStageId === 'CONFERMA' &&
      canPromote &&
      !permissionsLoading
    ) {
      setModalState({ kind: 'promote' });
      return;
    }
    if (
      key === 'archive' &&
      (canArchiveImmediate || canArchiveRequest) &&
      canArchiveOverride &&
      !permissionsLoading
    ) {
      setModalState({
        kind: 'archive',
        mode: canArchiveImmediate ? 'immediate' : 'request',
      });
      return;
    }
    if (typeof key === 'string' && key.startsWith('move_to:')) {
      const [, status] = key.split(':');
      if (status && allowedTransitions.has(status)) {
        setModalState({ kind: 'transition', targetStageId: status });
      }
    }
  };

  const targetStageName =
    modalState?.kind === 'transition'
      ? getUnifiedStageName(stageConfig, modalState.targetStageId)
      : undefined;

  return (
    <>
      <Dropdown trigger={['click']} menu={{ items, onClick: handleMenuClick }} placement="bottomRight">
        <Button
          size="small"
          type="text"
          icon={<EllipsisOutlined />}
          loading={permissionsLoading}
          disabled={permissionsLoading}
          onClick={(event) => event.stopPropagation()}
        />
      </Dropdown>

      <ConfirmModal
        open={modalState?.kind === 'transition'}
        title="Conferma spostamento"
        description={
          modalState?.kind === 'transition'
            ? `Confermi lo spostamento di "${entityName}" nello stage "${targetStageName}"?`
            : undefined
        }
        textareaLabel="Nota (opzionale)"
        onConfirm={(value) =>
          modalState?.kind === 'transition'
            ? handleTransitionConfirm(value, modalState.targetStageId)
            : Promise.resolve()
        }
        onClose={() => setModalState(null)}
        confirmText="Conferma spostamento"
      />

      <ConfirmModal
        open={modalState?.kind === 'promote'}
        title="Promuovi a PULL"
        description={`Confermi la promozione di "${entityName}" alla pipeline PULL?`}
        textareaLabel="Nota (opzionale)"
        onConfirm={(value) => (modalState?.kind === 'promote' ? handlePromoteConfirm(value) : Promise.resolve())}
        onClose={() => setModalState(null)}
        confirmText="Promuovi"
      />

      <ConfirmModal
        open={modalState?.kind === 'archive'}
        title={modalState?.kind === 'archive' && modalState.mode === 'request' ? 'Richiedi archiviazione' : 'Archivia contatto'}
        description={
          modalState?.kind === 'archive'
            ? modalState.mode === 'immediate'
              ? `Confermi l’archiviazione di "${entityName}"?`
              : `Inviare la richiesta di archiviazione per "${entityName}"?`
            : undefined
        }
        textareaLabel="Motivazione"
        textareaRequired
        onConfirm={(value) =>
          modalState?.kind === 'archive'
            ? handleArchiveConfirm(value)
            : Promise.resolve()
        }
        onClose={() => setModalState(null)}
        confirmText={modalState?.kind === 'archive' && modalState.mode === 'request' ? 'Invia richiesta' : 'Archivia'}
      />
    </>
  );
};
