import { useMemo, useState } from 'react';
import { EllipsisOutlined } from '@ant-design/icons';
import type { MenuProps } from 'antd';
import { App as AntApp, Button, Dropdown } from 'antd';
import { useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import type { Lead, PipelineType, SalesStageDefinition } from '../../types';
import { ConfirmModal } from '../common/ConfirmModal';
import { archiveContact, promote, transition } from '../../lib/api/pipeline';
import { usePermissions } from '../../state/permissions';

interface ActionMenuProps {
  lead: Lead;
  currentStage: SalesStageDefinition;
  stageOptions: SalesStageDefinition[];
  pipelineType: PipelineType;
  canArchiveOverride?: boolean;
}

type ModalState =
  | { kind: 'transition'; targetStage: SalesStageDefinition }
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

export const ActionMenu = ({
  lead,
  currentStage,
  stageOptions,
  pipelineType,
  canArchiveOverride = true,
}: ActionMenuProps) => {
  const { message } = AntApp.useApp();
  const queryClient = useQueryClient();
  const {
    canPromote,
    canArchiveImmediate,
    canArchiveRequest,
    canTransitionForward,
    canTransitionBackward,
  } = usePermissions();
  const [modalState, setModalState] = useState<ModalState | null>(null);

  const orderedStages = useMemo(() => {
    if (!stageOptions?.length) {
      return [currentStage];
    }
    return stageOptions;
  }, [currentStage, stageOptions]);

  const currentIndex = useMemo(
    () => orderedStages.findIndex((stage) => stage.status === currentStage.status),
    [currentStage.status, orderedStages],
  );

  const nextStage = currentIndex >= 0 ? orderedStages[currentIndex + 1] : undefined;
  const previousStage = currentIndex > 0 ? orderedStages[currentIndex - 1] : undefined;

  const moveToOptions = useMemo(
    () =>
      orderedStages
        .filter((stage) => stage.status !== currentStage.status)
        .map((stage) => ({ key: `move_to:${stage.status}`, label: stage.label })),
    [currentStage.status, orderedStages],
  );

  const archiveLabel = canArchiveImmediate
    ? 'Archivia'
    : canArchiveRequest
      ? 'Invia richiesta di archiviazione'
      : 'Archivia';

  const items = useMemo<MenuProps['items']>(() => {
    const menuItems: MenuProps['items'] = [
      {
        key: 'move_forward',
        label: 'Sposta avanti',
        disabled: !nextStage || !canTransitionForward,
      },
      {
        key: 'move_backward',
        label: 'Sposta indietro',
        disabled: !previousStage || !canTransitionBackward,
      },
      moveToOptions.length
        ? {
            key: 'move_to',
            label: 'Sposta a…',
            disabled: !canTransitionForward && !canTransitionBackward,
            children: moveToOptions,
          }
        : null,
      currentStage.status === 'CONFERMA'
        ? {
            key: 'promote',
            label: 'Promuovi a PULL',
            disabled: !canPromote,
          }
        : null,
      {
        key: 'archive',
        label: archiveLabel,
        disabled: !(canArchiveImmediate || canArchiveRequest) || !canArchiveOverride,
      },
    ];

    return menuItems.filter(Boolean) as MenuProps['items'];
  }, [
    archiveLabel,
    canArchiveImmediate,
    canArchiveOverride,
    canArchiveRequest,
    canPromote,
    canTransitionBackward,
    canTransitionForward,
    currentStage.status,
    moveToOptions,
    nextStage,
    previousStage,
  ]);

  const refreshPipelineData = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ predicate: ({ queryKey }) => filterLeadsQuery(queryKey) }),
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'summary', pipelineType] }),
      queryClient.invalidateQueries({ queryKey: ['pipeline', 'metrics', pipelineType] }),
    ]);
  };

  const handleTransitionConfirm = async (note: string, targetStage: SalesStageDefinition) => {
    try {
      await transition({
        contactId: lead.contactId,
        pipelineType,
        toStage: targetStage.status,
        note: note || undefined,
      });
      await refreshPipelineData();
      message.success('Operazione completata');
      setModalState(null);
    } catch (error) {
      throw new Error(mapErrorMessage(error));
    }
  };

  const handlePromoteConfirm = async (note: string) => {
    try {
      await promote({ contactId: lead.contactId, note: note || undefined });
      await refreshPipelineData();
      message.success('Operazione completata');
      setModalState(null);
    } catch (error) {
      throw new Error(mapErrorMessage(error));
    }
  };

  const handleArchiveConfirm = async (reason: string) => {
    try {
      await archiveContact({ contactId: lead.contactId, reason });
      await refreshPipelineData();
      message.success('Operazione completata');
      setModalState(null);
    } catch (error) {
      throw new Error(mapErrorMessage(error));
    }
  };

  const handleMenuClick: MenuProps['onClick'] = ({ key, domEvent }) => {
    domEvent.stopPropagation();
    if (key === 'move_forward' && nextStage && canTransitionForward) {
      setModalState({ kind: 'transition', targetStage: nextStage });
      return;
    }
    if (key === 'move_backward' && previousStage && canTransitionBackward) {
      setModalState({ kind: 'transition', targetStage: previousStage });
      return;
    }
    if (key === 'promote' && currentStage.status === 'CONFERMA' && canPromote) {
      setModalState({ kind: 'promote' });
      return;
    }
    if (key === 'archive' && (canArchiveImmediate || canArchiveRequest) && canArchiveOverride) {
      setModalState({
        kind: 'archive',
        mode: canArchiveImmediate ? 'immediate' : 'request',
      });
      return;
    }
    if (typeof key === 'string' && key.startsWith('move_to:')) {
      const [, status] = key.split(':');
      const targetStage = orderedStages.find((stage) => stage.status === status);
      if (targetStage && (canTransitionForward || canTransitionBackward)) {
        setModalState({ kind: 'transition', targetStage });
      }
    }
  };

  return (
    <>
      <Dropdown trigger={['click']} menu={{ items, onClick: handleMenuClick }} placement="bottomRight">
        <Button
          size="small"
          type="text"
          icon={<EllipsisOutlined />}
          onClick={(event) => event.stopPropagation()}
        />
      </Dropdown>

      <ConfirmModal
        open={modalState?.kind === 'transition'}
        title="Conferma spostamento"
        description={
          modalState?.kind === 'transition'
            ? `Confermi lo spostamento di "${lead.title}" nello stage "${modalState.targetStage.label}"?`
            : undefined
        }
        textareaLabel="Nota (opzionale)"
        onConfirm={(value) =>
          modalState?.kind === 'transition'
            ? handleTransitionConfirm(value, modalState.targetStage)
            : Promise.resolve()
        }
        onClose={() => setModalState(null)}
        confirmText="Conferma spostamento"
      />

      <ConfirmModal
        open={modalState?.kind === 'promote'}
        title="Promuovi a PULL"
        description={`Confermi la promozione di "${lead.title}" alla pipeline PULL?`}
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
              ? `Confermi l’archiviazione di "${lead.title}"?`
              : `Inviare la richiesta di archiviazione per "${lead.title}"?`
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
