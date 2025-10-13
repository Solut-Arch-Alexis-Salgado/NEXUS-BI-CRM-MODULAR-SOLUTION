import { Card, Col, Empty, Progress, Row, Space, Tag, Typography } from 'antd';
import type {
  PullPipelineItem,
  PullPipelineMetricsSnapshot,
  PullPipelineSummary,
} from '../types';
import type { PullBoardColumn } from '../hooks/usePullPipelineBoard';
import { PipelineActionMenu } from './pipeline/ActionMenu';
import { PULL_STAGE_MAP } from '../domain/pipeline/adapters';
import type { PipelineTransitionExtras } from '../domain/pipeline/types';
import { getArchiveReasons, isSuccessOnly } from '../domain/pipeline/archive';
import type { Outcome } from '../domain/pipeline/archive';
import './PipelineBoard.css';

interface PullPipelineBoardProps {
  columns: PullBoardColumn[];
  summary?: PullPipelineSummary;
  metrics?: PullPipelineMetricsSnapshot[];
  loading?: boolean;
  onItemClick?: (itemId: string) => void;
  onArchiveItem?: (item: PullPipelineItem, outcome: 'success' | 'negative') => void;
  onArchiveItemSuccessfully?: (item: PullPipelineItem) => void;
  canArchive?: boolean;
  archivingItemId?: string | null;
  onTransition: (item: PullPipelineItem, targetStageId: string, extras?: PipelineTransitionExtras) => void;
  transitioningItemId?: string | null;
  canTransition?: boolean;
  feedbackByItem?: Record<string, { type: 'success' | 'error'; message: string } | undefined>;
}

const statusColor: Record<string, string> = {
  NUOVO_ORDINE: 'blue',
  IN_LAVORAZIONE: 'gold',
  EVASO: 'green',
  NON_EVASO: 'red',
};

const formatCurrency = (value?: number) =>
  `€${(value ?? 0).toLocaleString('it-IT', { maximumFractionDigits: 0 })}`;

const FulfillmentProgress = ({ summary }: { summary: PullPipelineSummary }) => (
  <div style={{ display: 'grid', gap: 4 }}>
    <Typography.Text type="secondary">Tasso evasione</Typography.Text>
    <Progress
      percent={Math.round((summary.fulfilledRatio ?? 0) * 100)}
      size="small"
      status="active"
      showInfo
    />
  </div>
);

const PullPipelineCard = ({
  column,
  onItemClick,
  onArchiveItem,
  onArchiveItemSuccessfully,
  canArchive,
  archivingItemId,
  onTransition,
  transitioningItemId,
  canTransition,
  feedbackByItem,
}: {
  column: PullBoardColumn;
  onItemClick?: (itemId: string) => void;
  onArchiveItem?: (item: PullPipelineItem, outcome: 'success' | 'negative') => void;
  onArchiveItemSuccessfully?: (item: PullPipelineItem) => void;
  canArchive?: boolean;
  archivingItemId?: string | null;
  onTransition: (item: PullPipelineItem, targetStageId: string, extras?: PipelineTransitionExtras) => void;
  transitioningItemId?: string | null;
  canTransition?: boolean;
  feedbackByItem?: Record<string, { type: 'success' | 'error'; message: string } | undefined>;
}) => {
  const stageLookup = PULL_STAGE_MAP.byId;
  const stageOrder = PULL_STAGE_MAP.order;
  return (
    <Card
      title={
        <Space direction="vertical" size={4} style={{ width: '100%' }}>
          <Space align="center" style={{ justifyContent: 'space-between', width: '100%' }}>
            <Typography.Text strong>{column.stage.label}</Typography.Text>
            <Tag color={statusColor[column.stage.status]}>{column.stage.label}</Tag>
          </Space>
          <Typography.Text type="secondary">{column.stage.description}</Typography.Text>
        </Space>
      }
      bordered
      style={{ minHeight: 360 }}
    >
      {column.items.length === 0 ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nessun cliente" />
      ) : (
        <div className="kanban-list">
          {column.items.map((item) => {
            const feedback = feedbackByItem?.[item.id];
            const itemStage = stageLookup[item.status];
            const pipelineType = itemStage?.pipelineType ?? 'PULL';
            const stageKey = itemStage?.id ?? item.status;
            const successOnly = isSuccessOnly(pipelineType, stageKey);
            const archiveOutcome: Outcome = successOnly ? 'success' : 'negative';
            const archiveReasons = getArchiveReasons(pipelineType, stageKey, archiveOutcome);
            if (archiveReasons.length === 0 && import.meta.env.DEV) {
              console.warn('[PullPipelineBoard] Nessuna ragione di archiviazione trovata', {
                pipelineType,
                stageKey,
                archiveOutcome,
              });
            }
            const allowStandardArchive = !successOnly;
            const allowPositiveArchive = successOnly;
            const archiveDisabled = archivingItemId === item.id || transitioningItemId === item.id;
            return (
              <Card key={item.id} size="small" bordered className="deal-card" style={{ background: '#fafafa' }}>
                <Space direction="vertical" size={10} style={{ width: '100%' }}>
                  <Space align="center" style={{ justifyContent: 'space-between', width: '100%' }}>
                    <Typography.Link
                      style={{ fontWeight: 600 }}
                      onClick={(event) => {
                        event.stopPropagation();
                        onItemClick?.(item.id);
                      }}
                    >
                      {item.contactName ?? item.contactId}
                    </Typography.Link>
                    <Tag>{item.ownerName ?? item.ownerId}</Tag>
                  </Space>
                  <Space size={12} wrap>
                    <Typography.Text type="secondary">Valore atteso:</Typography.Text>
                    <Typography.Text>{formatCurrency(item.expectedValue)}</Typography.Text>
                  </Space>
                  <Typography.Text type="secondary">
                    Ultimo ordine:{' '}
                    {item.lastOrderDate
                      ? new Date(item.lastOrderDate).toLocaleDateString('it-IT')
                      : '—'}
                  </Typography.Text>
                  {itemStage ? (
                    <PipelineActionMenu
                      stage={itemStage}
                      stageLookup={stageLookup}
                      stageOrder={stageOrder}
                      entityName={item.contactName ?? item.contactId}
                      onTransition={(targetStageId, extras) => onTransition(item, targetStageId, extras)}
                      transitionInProgress={transitioningItemId === item.id}
                      onArchive={
                        canArchive && onArchiveItem && allowStandardArchive
                          ? (outcome) => onArchiveItem(item, outcome)
                          : undefined
                      }
                      onArchiveSuccessful={
                        canArchive && onArchiveItemSuccessfully && allowPositiveArchive
                          ? () => onArchiveItemSuccessfully(item)
                          : undefined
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
          })}
        </div>
      )}
    </Card>
  );
};

export const PullPipelineBoard = ({
  columns,
  summary,
  metrics,
  loading,
  onItemClick,
  onArchiveItem,
  onArchiveItemSuccessfully,
  canArchive,
  archivingItemId,
  onTransition,
  transitioningItemId,
  canTransition,
  feedbackByItem,
}: PullPipelineBoardProps) => {
  if (loading) {
    return <Typography.Text>Caricamento pipeline clienti attivi…</Typography.Text>;
  }

  const totalValue = metrics?.reduce((sum, snapshot) => sum + snapshot.totalValue, 0) ?? 0;

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      {summary ? (
        <Row gutter={[16, 16]}>
          <Col xs={24} md={8}>
            <div style={{ display: 'grid', gap: 4 }}>
              <Typography.Text type="secondary">Clienti in pipeline</Typography.Text>
              <Typography.Title level={4} style={{ margin: 0 }}>
                {summary.totalClients.toLocaleString('it-IT')}
              </Typography.Title>
            </div>
          </Col>
          <Col xs={24} md={8}>
            <FulfillmentProgress summary={summary} />
          </Col>
          <Col xs={24} md={8}>
            <div style={{ display: 'grid', gap: 4 }}>
              <Typography.Text type="secondary">Valore ordini in gestione</Typography.Text>
              <Typography.Title level={4} style={{ margin: 0 }}>{formatCurrency(totalValue)}</Typography.Title>
            </div>
          </Col>
        </Row>
      ) : null}

      <Row gutter={[16, 16]}>
        {columns.map((column) => (
          <Col key={column.stage.status} xs={24} sm={12} lg={6}>
            {column.query.isLoading ? (
              <Card loading bordered style={{ minHeight: 360 }} />
            ) : (
              <PullPipelineCard
                column={column}
                onItemClick={onItemClick}
                onArchiveItem={onArchiveItem}
                onArchiveItemSuccessfully={onArchiveItemSuccessfully}
                canArchive={canArchive}
                archivingItemId={archivingItemId}
                onTransition={onTransition}
                transitioningItemId={transitioningItemId}
                canTransition={canTransition}
                feedbackByItem={feedbackByItem}
              />
            )}
          </Col>
        ))}
      </Row>
    </Space>
  );
};
