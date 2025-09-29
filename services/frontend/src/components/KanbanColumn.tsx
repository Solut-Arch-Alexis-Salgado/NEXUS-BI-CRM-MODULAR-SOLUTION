import { useDroppable, useDraggable } from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import { CalendarOutlined, EuroOutlined } from '@ant-design/icons';
import { Card, Empty, Progress, Space, Tag, Typography } from 'antd';
import type { Lead, LeadStatus, PipelineColumn } from '../types';

interface KanbanColumnProps {
  column: PipelineColumn;
  loading?: boolean;
  activeLeadId?: string | null;
  onLeadClick?: (leadId: string) => void;
}

const statusColor: Record<LeadStatus, string> = {
  NEW: 'cyan',
  QUALIFY: 'geekblue',
  NEGOTIATE: 'purple',
  CONFIRM: 'orange',
  WON: 'green',
  LOST: 'red',
};

const dateFormatter = new Intl.DateTimeFormat('it-IT', {
  day: '2-digit',
  month: 'short',
});

const LeadCard = ({ lead, fallbackProbability }: { lead: Lead; fallbackProbability: number }) => (
  <Space direction="vertical" size={6} style={{ width: '100%' }}>
    <Typography.Text strong>{lead.title}</Typography.Text>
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
  </Space>
);

const DraggableLead = ({
  lead,
  fallbackProbability,
  isActive,
  onClick,
}: {
  lead: Lead;
  fallbackProbability: number;
  isActive: boolean;
  onClick?: (leadId: string) => void;
}) => {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: lead.id,
    data: { status: lead.status },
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
        cursor: 'grab',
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
      <LeadCard lead={lead} fallbackProbability={fallbackProbability} />
    </div>
  );
};

export const KanbanColumn = ({ column, loading, activeLeadId, onLeadClick }: KanbanColumnProps) => {
  const { setNodeRef, isOver } = useDroppable({ id: column.stage.status });

  return (
    <Card
      title={
        <Space direction="vertical" size={4} style={{ width: '100%' }}>
          <Space align="center" style={{ justifyContent: 'space-between', width: '100%' }}>
            <Typography.Text strong>{column.stage.label}</Typography.Text>
            <Tag color={statusColor[column.stage.status] ?? 'blue'}>{column.stage.status}</Tag>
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
      <div
        ref={setNodeRef}
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          minHeight: 120,
          padding: '4px 0',
          borderRadius: 8,
          background: isOver ? 'rgba(124, 58, 237, 0.08)' : 'transparent',
          transition: 'background 0.2s ease',
        }}
      >
        {column.leads.length === 0 ? (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Trascina qui un lead" />
        ) : (
          column.leads.map((lead) => (
            <DraggableLead
              key={lead.id}
              lead={lead}
              fallbackProbability={column.stage.probability}
              isActive={activeLeadId === lead.id}
              onClick={onLeadClick}
            />
          ))
        )}
      </div>
    </Card>
  );
};
