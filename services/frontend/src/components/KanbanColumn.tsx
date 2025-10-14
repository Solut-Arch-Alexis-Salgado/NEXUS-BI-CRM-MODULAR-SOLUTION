import { CalendarOutlined, EuroOutlined } from '@ant-design/icons';
import { Card, Empty, Space, Tag, Typography } from 'antd';
import type { ClientType, Lead, SalesStageDefinition } from '../types';
import type { PipelineTransitionExtras, UnifiedPipelineStage } from '../domain/pipeline/types';
import { isSuccessOnly } from '../domain/pipeline/archive';
import { PipelineActionMenu } from './pipeline/ActionMenu';
import './pipeline/KanbanColumn.css';

interface KanbanColumnProps {
  stage: SalesStageDefinition;
  leads: Lead[];
  totalValue: number;
  loading?: boolean;
  onLeadClick?: (leadId: string) => void;
  onPromoteLead?: (lead: Lead) => void;
  onArchiveLead?: (lead: Lead, outcome: 'success' | 'negative') => void;
  onArchiveLeadSuccessfully?: (lead: Lead) => void;
  canArchive?: boolean;
  onTransition: (lead: Lead, targetStageId: string, extras?: PipelineTransitionExtras) => void;
  transitioningLeadId?: string | null;
  promotingLeadId?: string | null;
  archivingLeadId?: string | null;
  stageLookup: Record<string, UnifiedPipelineStage>;
  stageOrder: string[];
  canTransition?: boolean;
  feedbackByLead?: Record<string, { type: 'success' | 'error'; message: string } | undefined>;
  clientTypeByLead?: Record<string, ClientType | undefined>;
}

const dateFormatter = new Intl.DateTimeFormat('it-IT', {
  day: '2-digit',
  month: 'short',
});

const LeadDetails = ({
  lead,
  onLeadClick,
  ownerLabel,
  showClientType,
  clientType,
}: {
  lead: Lead;
  onLeadClick?: (leadId: string) => void;
  ownerLabel: string;
  showClientType: boolean;
  clientType?: ClientType;
}) => (
  <Space direction="vertical" size={6} style={{ width: '100%' }}>
    <Space align="center" style={{ justifyContent: 'space-between', width: '100%' }}>
      <Typography.Link
        style={{ fontWeight: 600 }}
        onClick={(event) => {
          event.stopPropagation();
          onLeadClick?.(lead.id);
        }}
      >
        {lead.title}
      </Typography.Link>
      <Tag data-testid="badge-owner">{ownerLabel}</Tag>
    </Space>
    {showClientType && clientType ? (
      <Tag data-testid="badge-client-type">Tipo cliente: {clientType}</Tag>
    ) : null}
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
  clientTypeByLead,
}: KanbanColumnProps) => {
  const unifiedStage = stageLookup[stage.status];
  const stageVariant = stage.status === 'ATTIVO' ? 'won' : stage.status === 'PERSO' ? 'lost' : null;
  const cardClassName = stageVariant
    ? `pipeline-kanban-card pipeline-kanban-card--${stageVariant}`
    : 'pipeline-kanban-card';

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
      className={cardClassName}
      loading={loading}
      bordered
      style={{ minHeight: 360 }}
    >
      {leads.length === 0 ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nessun lead in questo stage" />
      ) : (
        <div className="kanban-list">
          {leads.map((lead) => {
            const feedback = feedbackByLead?.[lead.id];
            const clientType = clientTypeByLead?.[lead.id] ?? lead.clientType;
            const showClientTypeBadge = stage.status === 'QUALIFICATI';
            const archiveDisabled = archivingLeadId === lead.id || transitioningLeadId === lead.id;
            const canPromoteFromStage = stage.status === 'ATTIVO';
            const transitionBlocked = stage.status === 'QUALIFICATI' && !clientType;
            const canTransitionFromLead = Boolean(canTransition) && !transitionBlocked;
            const leadFeedback =
              feedback ??
              (transitionBlocked
                ? { type: 'error', message: 'Seleziona il tipo cliente per avanzare' }
                : undefined);

            const handleTransition = (targetStageId: string, extras?: PipelineTransitionExtras) => {
              const nextExtras = clientType ? { ...extras, clientType } : extras;
              onTransition(lead, targetStageId, nextExtras);
            };

            const successOnly = unifiedStage
              ? isSuccessOnly(unifiedStage.pipelineType, unifiedStage.id)
              : false;

            return (
              <Card
                key={lead.id}
                size="small"
                bordered
                className="pipeline-kanban-card__item deal-card"
              >
                <Space direction="vertical" size={12} className="pipeline-kanban-card__item-content">
                  <LeadDetails
                    lead={lead}
                    onLeadClick={onLeadClick}
                    ownerLabel={lead.ownerName ?? lead.ownerId}
                    showClientType={showClientTypeBadge}
                    clientType={clientType}
                  />
                  {unifiedStage ? (
                    <PipelineActionMenu
                      stage={unifiedStage}
                      stageLookup={stageLookup}
                      stageOrder={stageOrder}
                      entityName={lead.title}
                      onTransition={(targetStageId, extras) => handleTransition(targetStageId, extras)}
                      transitionInProgress={transitioningLeadId === lead.id}
                      onPromote={
                        onPromoteLead && canPromoteFromStage ? () => onPromoteLead(lead) : undefined
                      }
                      onArchiveSuccessful={
                        successOnly && canArchive
                          ? () => onArchiveLeadSuccessfully?.(lead)
                          : undefined
                      }
                      onArchive={
                        successOnly || !canArchive
                          ? undefined
                          : (outcome) => onArchiveLead?.(lead, outcome)
                      }
                      promoteDisabled={
                        stage.status !== 'ATTIVO' || promotingLeadId === lead.id || transitioningLeadId === lead.id
                      }
                      archiveDisabled={archiveDisabled}
                      archiveSuccessfulDisabled={archiveDisabled}
                      canTransition={canTransitionFromLead}
                      feedback={leadFeedback}
                    />
                  ) : null}
                </Space>
              </Card>
            );
          })}
        </div>
      )}
    </Card>
  );
};
