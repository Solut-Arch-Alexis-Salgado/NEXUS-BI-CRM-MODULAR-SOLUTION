import { CalendarOutlined, EuroOutlined } from '@ant-design/icons';
import type { ReactNode } from 'react';
import { Card, Empty, Progress, Space, Tag, Typography } from 'antd';
import type { Lead, LeadStatus, PipelineColumn, PipelineType } from '../types';
import type { UnifiedPipelineStageConfig } from '../domain/pipeline/types';
import '../styles/kanban.css';
import { ActionMenu } from './pipeline/ActionMenu';

interface KanbanColumnProps {
  column: PipelineColumn;
  loading?: boolean;
  onLeadClick?: (leadId: string) => void;
  onPromoteLead?: (lead: Lead) => void;
  onArchiveLead?: (lead: Lead) => void;
  promotingLeadId?: string | null;
  archivingLeadId?: string | null;
  canArchive?: boolean;
  pipelineType: PipelineType;
  stageConfig: UnifiedPipelineStageConfig;
  recentlyTransitioned?: Set<string>;
  onTransitionSuccess?: (entityId: string, stageId: string) => void;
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
  actionMenu,
  onOpen,
  showBadge,
}: {
  lead: Lead;
  fallbackProbability: number;
  actionMenu?: ReactNode;
  onOpen?: () => void;
  showBadge?: boolean;
}) => (
  <Space direction="vertical" size={8} style={{ width: '100%' }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
      <Space size={4} align="center" wrap>
        <Typography.Link
          style={{ fontWeight: 600 }}
          onClick={(event) => {
            event.stopPropagation();
            onOpen?.();
          }}
        >
          {lead.title}
        </Typography.Link>
        {showBadge ? (
          <Tag color="processing" style={{ marginInlineStart: 0 }}>
            Stato aggiornato
          </Tag>
        ) : null}
      </Space>
      {actionMenu}
    </div>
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

export const KanbanColumn = ({
  column,
  loading,
  onLeadClick,
  canArchive,
  pipelineType,
  stageConfig,
  recentlyTransitioned,
  onTransitionSuccess,
}: KanbanColumnProps) => (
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
    <div className="kanban-dropzone" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {column.leads.length === 0 ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nessun lead in questa colonna" />
      ) : (
        column.leads.map((lead) => {
          const actionMenu = (
            <ActionMenu
              entityId={lead.id}
              entityName={lead.title}
              contactId={lead.contactId}
              currentStageId={column.stage.status}
              pipelineType={pipelineType}
              stageConfig={stageConfig}
              canArchiveOverride={Boolean(canArchive)}
              onTransitionSuccess={onTransitionSuccess}
            />
          );

          return (
            <div
              key={lead.id}
              style={{
                borderRadius: 8,
                background: '#f7f7f9',
                padding: '12px 16px',
              }}
              onClick={() => onLeadClick?.(lead.id)}
            >
              <LeadCard
                lead={lead}
                fallbackProbability={column.stage.probability}
                actionMenu={actionMenu}
                onOpen={() => onLeadClick?.(lead.id)}
                showBadge={recentlyTransitioned?.has(lead.id)}
              />
            </div>
          );
        })
      )}
    </div>
  </Card>
);
