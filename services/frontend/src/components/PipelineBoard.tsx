import { Col, Empty, Row, Skeleton, Typography } from 'antd';
import type {
  Lead,
  LeadStatus,
  PipelineColumn,
  PipelineSummary,
  PipelineType,
} from '../types';
import type { UnifiedPipelineStageConfig } from '../domain/pipeline/types';
import { KanbanColumn } from './KanbanColumn';

interface PipelineBoardProps {
  columns: PipelineColumn[];
  summary?: PipelineSummary;
  loading?: boolean;
  onLeadMove?: (leadId: string, newStatus: LeadStatus) => void;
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
const formatCurrency = (value: number) => `€${value.toLocaleString('it-IT', { maximumFractionDigits: 0 })}`;

export const PipelineBoard = ({
  columns,
  summary,
  loading,
  onLeadClick,
  onPromoteLead,
  onArchiveLead,
  promotingLeadId,
  archivingLeadId,
  canArchive,
  pipelineType,
  stageConfig,
  recentlyTransitioned,
  onTransitionSuccess,
}: PipelineBoardProps) => {
  if (!loading && columns.every((column) => column.leads.length === 0)) {
    return <Empty description="Nessun lead in pipeline" />;
  }
  return (
    <>
      {summary ? (
        <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
          <Col xs={24} md={8}>
            <div style={{ display: 'grid', gap: 4 }}>
              <Typography.Text type="secondary">Lead totali</Typography.Text>
              <Typography.Title level={4} style={{ margin: 0 }}>
                {summary.totalLeads.toLocaleString('it-IT')}
              </Typography.Title>
            </div>
          </Col>
          <Col xs={24} md={8}>
            <div style={{ display: 'grid', gap: 4 }}>
              <Typography.Text type="secondary">Pipeline ponderata</Typography.Text>
              <Typography.Title level={4} style={{ margin: 0 }}>
                {formatCurrency(summary.weightedPipeline)}
              </Typography.Title>
            </div>
          </Col>
          <Col xs={24} md={8}>
            <div style={{ display: 'grid', gap: 4 }}>
              <Typography.Text type="secondary">Forecast 90 giorni</Typography.Text>
              <Typography.Title level={4} style={{ margin: 0 }}>
                {formatCurrency(summary.forecastNext90Days)}
              </Typography.Title>
            </div>
          </Col>
        </Row>
      ) : null}
      <Row gutter={[16, 16]}>
        {columns.map((column) => (
          <Col key={column.stage.status} xs={24} sm={12} lg={6} xl={6}>
            {loading ? (
              <Skeleton active paragraph={{ rows: 6 }} />
            ) : (
              <KanbanColumn
                column={column}
                loading={loading}
                onLeadClick={onLeadClick}
                onPromoteLead={onPromoteLead}
                onArchiveLead={onArchiveLead}
                promotingLeadId={promotingLeadId ?? null}
                archivingLeadId={archivingLeadId ?? null}
                canArchive={canArchive}
                pipelineType={pipelineType}
                stageConfig={stageConfig}
                recentlyTransitioned={recentlyTransitioned}
                onTransitionSuccess={onTransitionSuccess}
              />
            )}
          </Col>
        ))}
      </Row>
    </>
  );
};
