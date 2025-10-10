import { Col, Empty, Row, Skeleton, Typography } from 'antd';
import type { ClientType, Lead, PipelineSummary } from '../types';
import type { PushPipelineColumn } from '../hooks/usePushPipelineBoard';
import { KanbanColumn } from './KanbanColumn';
import { PUSH_STAGE_MAP } from '../domain/pipeline/adapters';
import type { PipelineTransitionExtras } from '../domain/pipeline/types';
import './PipelineBoard.css';

interface PipelineBoardProps {
  columns: PushPipelineColumn[];
  summary?: PipelineSummary;
  loading?: boolean;
  onLeadClick?: (leadId: string) => void;
  onPromoteLead?: (lead: Lead) => void;
  onArchiveLead?: (lead: Lead) => void;
  onArchiveLeadSuccessfully?: (lead: Lead) => void;
  onTransition: (lead: Lead, targetStageId: string, extras?: PipelineTransitionExtras) => void;
  transitioningLeadId?: string | null;
  promotingLeadId?: string | null;
  archivingLeadId?: string | null;
  canArchive?: boolean;
  canTransition?: boolean;
  feedbackByLead?: Record<string, { type: 'success' | 'error'; message: string } | undefined>;
  clientTypeByLead?: Record<string, ClientType | undefined>;
}

const formatCurrency = (value: number) => `€${value.toLocaleString('it-IT', { maximumFractionDigits: 0 })}`;

export const PipelineBoard = ({
  columns,
  summary,
  loading,
  onLeadClick,
  onPromoteLead,
  onArchiveLead,
  onArchiveLeadSuccessfully,
  onTransition,
  transitioningLeadId,
  promotingLeadId,
  archivingLeadId,
  canArchive,
  canTransition,
  feedbackByLead,
  clientTypeByLead,
}: PipelineBoardProps) => {
  const stageLookup = PUSH_STAGE_MAP.byId;
  const stageOrder = PUSH_STAGE_MAP.order;
  const hasLeads = columns.some((column) => column.leads.length > 0);

  if (!loading && !hasLeads) {
    return <Empty description="Nessun lead in pipeline" />;
  }

  return (
    <div className="pipeline-board">
      {summary ? (
        <Row gutter={[16, 16]} className="pipeline-board__summary">
          <Col xs={24} md={8}>
            <div className="pipeline-board__summary-item">
              <Typography.Text type="secondary">Lead totali</Typography.Text>
              <Typography.Title level={4} style={{ margin: 0 }}>
                {summary.totalLeads.toLocaleString('it-IT')}
              </Typography.Title>
            </div>
          </Col>
          <Col xs={24} md={8}>
            <div className="pipeline-board__summary-item">
              <Typography.Text type="secondary">Pipeline ponderata</Typography.Text>
              <Typography.Title level={4} style={{ margin: 0 }}>
                {formatCurrency(summary.weightedPipeline)}
              </Typography.Title>
            </div>
          </Col>
          <Col xs={24} md={8}>
            <div className="pipeline-board__summary-item">
              <Typography.Text type="secondary">Forecast 90 giorni</Typography.Text>
              <Typography.Title level={4} style={{ margin: 0 }}>
                {formatCurrency(summary.forecastNext90Days)}
              </Typography.Title>
            </div>
          </Col>
        </Row>
      ) : null}
      <div className="pipeline-board__scroll">
        <div className="pipeline-board__columns">
          {columns.map((column) => (
            <div className="pipeline-board__column" key={column.stage.status}>
              {loading || column.query.isLoading ? (
                <Skeleton active paragraph={{ rows: 6 }} />
              ) : (
                <KanbanColumn
                  stage={column.stage}
                  leads={column.leads}
                  totalValue={column.totalValue}
                  loading={loading}
                  onLeadClick={onLeadClick}
                  onPromoteLead={onPromoteLead}
                  onArchiveLead={onArchiveLead}
                  onArchiveLeadSuccessfully={onArchiveLeadSuccessfully}
                  canArchive={canArchive}
                  onTransition={onTransition}
                  transitioningLeadId={transitioningLeadId}
                  promotingLeadId={promotingLeadId}
                  archivingLeadId={archivingLeadId}
                  stageLookup={stageLookup}
                  stageOrder={stageOrder}
                  canTransition={canTransition}
                  feedbackByLead={feedbackByLead}
                  clientTypeByLead={clientTypeByLead}
                />
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
