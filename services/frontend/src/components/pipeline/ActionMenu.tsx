import { EllipsisOutlined } from '@ant-design/icons';
import type { MenuProps } from 'antd';
import { Button, Dropdown } from 'antd';
import type { Lead, SalesStageDefinition } from '../../types';

interface ActionMenuProps {
  lead: Lead;
  currentStage: SalesStageDefinition;
  canArchive?: boolean;
}

type ActionKey = 'move_forward' | 'move_backward' | 'move_to' | 'promote' | 'archive';

const ACTION_LABELS: Record<ActionKey, string> = {
  move_forward: 'Sposta avanti',
  move_backward: 'Sposta indietro',
  move_to: 'Sposta a…',
  promote: 'Promuovi a PULL',
  archive: 'Archivia',
};

const LOG_PREFIX = '[Pipeline::ActionMenu]';

export const ActionMenu = ({ lead, currentStage, canArchive }: ActionMenuProps) => {
  const showPromote = currentStage.status === 'CONFERMA';

  const items: MenuProps['items'] = [
    { key: 'move_forward', label: ACTION_LABELS.move_forward },
    { key: 'move_backward', label: ACTION_LABELS.move_backward },
    { key: 'move_to', label: ACTION_LABELS.move_to },
    showPromote ? { key: 'promote', label: ACTION_LABELS.promote } : null,
    { key: 'archive', label: ACTION_LABELS.archive, disabled: !canArchive },
  ].filter(Boolean) as MenuProps['items'];

  const handleMenuClick: MenuProps['onClick'] = ({ key, domEvent }) => {
    domEvent.stopPropagation();
    const actionKey = key as ActionKey;

    console.log(LOG_PREFIX, ACTION_LABELS[actionKey] ?? key, {
      action: actionKey,
      leadId: lead.id,
      leadTitle: lead.title,
      fromStage: currentStage.status,
    });
  };

  return (
    <Dropdown
      trigger={['click']}
      menu={{ items, onClick: handleMenuClick }}
      placement="bottomRight"
    >
      <Button
        size="small"
        type="text"
        icon={<EllipsisOutlined />}
        onClick={(event) => event.stopPropagation()}
      />
    </Dropdown>
  );
};
