import { CalendarOutlined, EuroOutlined } from '@ant-design/icons';
import { Card, Empty, Space, Typography } from 'antd';
import type { Lead, SalesStageDefinition } from '../types';
import type { UnifiedPipelineStage } from '../domain/pipeline/types';
import { PipelineActionMenu } from './pipeline/ActionMenu';
import './pipeline/KanbanColumn.css';

interface KanbanColumnProps {
  stage: SalesStageDefinition;
  leads: Lead[];
  totalValue: number;
  loading?: boolean;
  onLeadClick?: (leadId: string) => void;
  onPromoteLead?: (lead: Lead) => void;
  onArchiveLead?: (lead: Lead) => void;
  onArchiveLeadSuccessfully?: (lead: Lead) => void;
  canArchive?: boolean;
  onTransition: (lead: Lead, targetStageId: string) => void;
  transitioningLeadId?: string | null;
  promotingLeadId?: string | null;
  archivingLeadId?: string | null;
  stageLookup: Record<string, UnifiedPipelineStage>;
  stageOrder: string[];
  canTransition?: boolean;
  feedbackByLead?: Record<string, { type: 'success' | 'error'; message: string } | undefined>;
}

const dateFormatter = new Intl.DateTimeFormat('it-IT', {
  day: '2-digit',
  month: 'short',
});

const LeadDetails = ({ lead, onLeadClick }: { lead: Lead; onLeadClick?: (leadId: string) => void }) => (
  <Space direction="vertical" size={6} style={{ width: '100%' }}>
    <Typography.Link
      style={{ fontWeight: 600 }}
      onClick={(event) => {
        event.stopPropagation();
        onLeadClick?.(lead.id);
      }}
    >
      {lead.title}
    </Typography.Link>
    <Space size="small">
      <EuroOutlined />
      <Typography.Text>€{(lead.value ?? 0).toLocaleString('it-IT')}</Typography.Text>
    </Space>
    {lead.expectedCloseDate ? (
      <Space size="small">
        <CalendarOutlined />
        <Typography.Text type="secondary">
          Chiusura prevista {dateFormatter.format(new Date(lead.expectedCloseDate))}
        </Typography.Text>
      </Space>
    ) : null}
  </Space>
);

export const KanbanColumn = ({
  stage,
  leads,
  totalValue,
  loading,
  onLeadClick,
  onPromoteLead,
  onArchiveLead,
  onArchiveLeadSuccessfully,
  canArchive,
  onTransition,
  transitioningLeadId,
  promotingLeadId,
  archivingLeadId,
  stageLookup,
  stageOrder,
  canTransition,
  feedbackByLead,
}: KanbanColumnProps) => {
  const unifiedStage = stageLookup[stage.status];

  return (
    <Card
      title={
        <Space direction="vertical" size={4} style={{ width: '100%' }}>
          <Space align="center" style={{ justifyContent: 'space-between', width: '100%' }}>
            <Typography.Text strong>{stage.label}</Typography.Text>
            <Typography.Text type="secondary">{Math.round(stage.probability * 100)}%</Typography.Text>
          </Space>
          <Typography.Text type="secondary">
            {leads.length} lead · Weighted €
            {Math.round(totalValue * stage.probability).toLocaleString('it-IT')}
          </Typography.Text>
        </Space>
      }
      className="pipeline-kanban-card"
      loading={loading}
      bordered
      style={{ minHeight: 360 }}
      bodyStyle={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}
    >
      {leads.length === 0 ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nessun lead in questo stage" />
      ) : (
        leads.map((lead) => {
          const feedback = feedbackByLead?.[lead.id];
          const allowStandardArchive = stage.status === 'NUOVI' || stage.status === 'ATTIVO' || stage.status === 'PERSO';
          const allowPositiveArchive = stage.status === 'ATTIVO';
          const archiveDisabled = archivingLeadId === lead.id || transitioningLeadId === lead.id;
          const canPromoteFromStage = stage.status === 'ATTIVO';
          return (
            <Card key={lead.id} size="small" bordered style={{ background: '#fafafa' }}>
              <Space direction="vertical" size={12} style={{ width: '100%' }}>
                <LeadDetails lead={lead} onLeadClick={onLeadClick} />
                {unifiedStage ? (
                  <PipelineActionMenu
                    stage={unifiedStage}
                    stageLookup={stageLookup}
                    stageOrder={stageOrder}
                    entityName={lead.title}
                    onTransition={(targetStageId) => onTransition(lead, targetStageId)}
                    transitionInProgress={transitioningLeadId === lead.id}
                    onPromote={
                      onPromoteLead && canPromoteFromStage ? () => onPromoteLead(lead) : undefined
                    }
                    onArchive={
                      canArchive && onArchiveLead && allowStandardArchive
                        ? () => onArchiveLead(lead)
                        : undefined
                    }
                    onArchiveSuccessful={
                      canArchive && onArchiveLeadSuccessfully && allowPositiveArchive
                        ? () => onArchiveLeadSuccessfully(lead)
                        : undefined
                    }
                    promoteDisabled={
                      stage.status !== 'ATTIVO' || promotingLeadId === lead.id || transitioningLeadId === lead.id
                    }
                    archiveDisabled={archiveDisabled}
                    archiveSuccessfulDisabled={archiveDisabled}
                    canTransition={canTransition}
                    feedback={feedback}
                  />
                ) : null}
              </Space>
            </Card>
          );
        })
      )}
    </Card>
  );
};
