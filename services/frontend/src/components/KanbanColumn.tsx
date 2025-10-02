import { useDroppable, useDraggable } from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import { CalendarOutlined, EuroOutlined } from '@ant-design/icons';
import type { ReactNode } from 'react';
import { Button, Card, Empty, Progress, Space, Tag, Typography } from 'antd';
import type { Lead, LeadStatus, PipelineColumn } from '../types';
import '../styles/kanban.css';

interface KanbanColumnProps {
  column: PipelineColumn;
  loading?: boolean;
  activeLeadId?: string | null;
  onLeadClick?: (leadId: string) => void;
  onPromoteLead?: (lead: Lead) => void;
  onArchiveLead?: (lead: Lead) => void;
  promotingLeadId?: string | null;
  archivingLeadId?: string | null;
  canArchive?: boolean;
  canTransition?: boolean;
}

const statusColor: Record<LeadStatus, string> = {
  NUOVI: 'cyan',
  QUALIFICATI: 'geekblue',
  PROPOSTA: 'blue',
  NEGOZIAZIONE: 'purple',
  CONFERMA: 'orange',
  ATTIVO: 'green',
  PERSO: 'red',
};

const dateFormatter = new Intl.DateTimeFormat('it-IT', {
  day: '2-digit',
  month: 'short',
});

const LeadCard = ({
  lead,
  fallbackProbability,
  actions,
  onOpen,
}: {
  lead: Lead;
  fallbackProbability: number;
  actions?: ReactNode;
  onOpen?: () => void;
}) => (
  <Space direction="vertical" size={6} style={{ width: '100%' }}>
    <Typography.Link
      style={{ fontWeight: 600 }}
      onClick={(event) => {
        event.stopPropagation();
        onOpen?.();
      }}
    >
      {lead.title}
    </Typography.Link>
    <Space size="small">
      <EuroOutlined />
      <Typography.Text>€{(lead.value ?? 0).toLocaleString('it-IT')}</Typography.Text>
    </Space>
    {lead.expectedCloseDate && (
      <Space size="small">
        <CalendarOutlined />
        <Typography.Text type="secondary">
          Chiusura prevista {dateFormatter.format(new Date(lead.expectedCloseDate))}
        </Typography.Text>
      </Space>
    )}
    <Progress
      percent={Math.round((lead.probability ?? fallbackProbability) * 100)}
      size="small"
      showInfo={false}
    />
    {actions}
  </Space>
);

const DraggableLead = ({
  lead,
  fallbackProbability,
  isActive,
  onClick,
  actions,
  canTransition = true,
}: {
  lead: Lead;
  fallbackProbability: number;
  isActive: boolean;
  onClick?: (leadId: string) => void;
  actions?: ReactNode;
  canTransition?: boolean;
}) => {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: lead.id,
    data: { status: lead.status },
    disabled: !canTransition,
  });

  const style = transform
    ? {
        transform: CSS.Translate.toString(transform),
      }
    : undefined;

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      style={{
        ...style,
        opacity: isDragging ? 0.4 : 1,
        cursor: canTransition ? 'grab' : 'default',
        borderRadius: 8,
        background: isActive ? '#f0f5ff' : '#f7f7f9',
        padding: '12px 16px',
        boxShadow: isActive ? '0 0 0 2px rgba(124, 58, 237, 0.2)' : 'none',
      }}
      onClick={() => {
        if (!isDragging) {
          onClick?.(lead.id);
        }
      }}
    >
      <LeadCard
        lead={lead}
        fallbackProbability={fallbackProbability}
        actions={actions}
        onOpen={() => onClick?.(lead.id)}
      />
    </div>
  );
};

export const KanbanColumn = ({
  column,
  loading,
  activeLeadId,
  onLeadClick,
  onPromoteLead,
  onArchiveLead,
  promotingLeadId,
  archivingLeadId,
  canArchive,
  canTransition = true,
}: KanbanColumnProps) => {
  const { setNodeRef, isOver } = useDroppable({ id: column.stage.status, disabled: !canTransition });
  const dropzoneClassName = ['kanban-dropzone', isOver && canTransition ? 'kanban-dropzone--active' : null]
    .filter(Boolean)
    .join(' ');

  return (
    <Card
      title={
        <Space direction="vertical" size={4} style={{ width: '100%' }}>
          <Space align="center" style={{ justifyContent: 'space-between', width: '100%' }}>
            <Typography.Text strong>{column.stage.label}</Typography.Text>
            <Tag color={statusColor[column.stage.status] ?? 'blue'}>{column.stage.label}</Tag>
          </Space>
          <Typography.Text type="secondary">
            {column.leads.length} lead · Weighted €
            {Math.round(column.totalValue * column.stage.probability).toLocaleString('it-IT')}
          </Typography.Text>
        </Space>
      }
      loading={loading}
      bordered
      style={{ minHeight: 360 }}
      bodyStyle={{ padding: 16 }}
    >
      <div ref={setNodeRef} className={dropzoneClassName} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {column.leads.length === 0 ? (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Trascina qui un lead" />
        ) : (
          column.leads.map((lead) => {
            const canPromote = column.stage.status === 'CONFERMA' && Boolean(onPromoteLead);
            const canArchiveLead =
              Boolean(canArchive && onArchiveLead) &&
              (column.stage.status === 'ATTIVO' || column.stage.status === 'PERSO');

            const actions: ReactNode | undefined = canPromote || canArchiveLead ? (
              <Space direction="vertical" size={8} style={{ width: '100%' }}>
                {canPromote ? (
                  <>
                    <Button
                      size="small"
                      type="primary"
                      loading={promotingLeadId === lead.id}
                      onClick={(event) => {
                        event.stopPropagation();
                        onPromoteLead?.(lead);
                      }}
                    >
                      Promuovi alla Pipeline PULL
                    </Button>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      Mentre aspettano il primo ordine ne fanno uno nuovo
                    </Typography.Text>
                  </>
                ) : null}
                {canArchiveLead ? (
                  <Button
                    size="small"
                    danger
                    ghost
                    loading={archivingLeadId === lead.id}
                    onClick={(event) => {
                      event.stopPropagation();
                      onArchiveLead?.(lead);
                    }}
                  >
                    Archivia
                  </Button>
                ) : null}
              </Space>
            ) : undefined;
            return (
              <DraggableLead
                key={lead.id}
                lead={lead}
                fallbackProbability={column.stage.probability}
                isActive={activeLeadId === lead.id}
                onClick={onLeadClick}
                actions={actions}
                canTransition={canTransition}
              />
            );
          })
        )}
      </div>
    </Card>
  );
};
