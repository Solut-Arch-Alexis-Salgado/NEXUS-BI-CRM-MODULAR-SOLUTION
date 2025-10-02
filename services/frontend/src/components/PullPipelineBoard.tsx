import { Button, Col, Empty, Progress, Row, Space, Tag, Typography, Card } from 'antd';
import type {
  PullPipelineColumn,
  PullPipelineMetricsSnapshot,
  PullPipelineStatus,
  PullPipelineSummary,
  PullPipelineItem,
} from '../types';
import type { UnifiedPipelineStageConfig } from '../domain/pipeline/types';
import { ActionMenu } from './pipeline/ActionMenu';

const statusLabel: Record<PullPipelineStatus, string> = {
  NUOVO_ORDINE: 'Nuovo ordine',
  IN_LAVORAZIONE: 'In lavorazione',
  EVASO: 'Evaso',
  NON_EVASO: 'Non evaso',
};

const statusColor: Record<PullPipelineStatus, string> = {
  NUOVO_ORDINE: 'blue',
  IN_LAVORAZIONE: 'gold',
  EVASO: 'green',
  NON_EVASO: 'red',
};

interface PullPipelineBoardProps {
  columns: PullPipelineColumn[];
  summary?: PullPipelineSummary;
  metrics?: PullPipelineMetricsSnapshot[];
  loading?: boolean;
  onItemClick?: (itemId: string) => void;
  onArchiveItem?: (item: PullPipelineItem) => void;
  canArchive?: boolean;
  archivingItemId?: string | null;
  stageConfig: UnifiedPipelineStageConfig;
  recentlyTransitioned?: Set<string>;
  onTransitionSuccess?: (entityId: string, stageId: string) => void;
}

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
  canArchive,
  archivingItemId,
  stageConfig,
  recentlyTransitioned,
  onTransitionSuccess,
}: {
  column: PullPipelineColumn;
  onItemClick?: (itemId: string) => void;
  onArchiveItem?: (item: PullPipelineItem) => void;
  canArchive?: boolean;
  archivingItemId?: string | null;
  stageConfig: UnifiedPipelineStageConfig;
  recentlyTransitioned?: Set<string>;
  onTransitionSuccess?: (entityId: string, stageId: string) => void;
}) => (
  <Card
    title={
      <Space direction="vertical" size={4} style={{ width: '100%' }}>
        <Space align="center" style={{ justifyContent: 'space-between', width: '100%' }}>
          <Typography.Text strong>{column.label}</Typography.Text>
          <Tag color={statusColor[column.status]}>{statusLabel[column.status]}</Tag>
        </Space>
        <Typography.Text type="secondary">{column.description}</Typography.Text>
      </Space>
    }
    bordered
    style={{ minHeight: 360 }}
  >
    <Space direction="vertical" size={12} style={{ width: '100%' }}>
      {column.items.length === 0 ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nessun cliente" />
      ) : (
        column.items.map((item) => {
          const actionMenu = (
            <ActionMenu
              entityId={item.id}
              entityName={item.contactName ?? item.contactId}
              contactId={item.contactId}
              currentStageId={item.status}
              pipelineType="PULL"
              stageConfig={stageConfig}
              canArchiveOverride={Boolean(canArchive && (item.status === 'EVASO' || item.status === 'NON_EVASO'))}
              onTransitionSuccess={onTransitionSuccess}
            />
          );

          return (
            <Card key={item.id} size="small" bordered style={{ background: '#fafafa' }}>
              <Space direction="vertical" size={6} style={{ width: '100%' }}>
                <Space align="center" style={{ justifyContent: 'space-between', width: '100%' }}>
                  <Space size={4} align="center" wrap>
                    <Typography.Link
                      style={{ fontWeight: 600 }}
                      onClick={(event) => {
                        event.stopPropagation();
                        onItemClick?.(item.id);
                      }}
                    >
                      {item.contactName ?? item.contactId}
                    </Typography.Link>
                    {recentlyTransitioned?.has(item.id) ? (
                      <Tag color="processing" style={{ marginInlineStart: 0 }}>
                        Stato aggiornato
                      </Tag>
                    ) : null}
                  </Space>
                  <Space size={8} align="center">
                    <Tag>{item.ownerName ?? item.ownerId}</Tag>
                    {actionMenu}
                  </Space>
                </Space>
                <Space size={12} wrap>
                  <Typography.Text type="secondary">Valore atteso:</Typography.Text>
                  <Typography.Text>{formatCurrency(item.expectedValue)}</Typography.Text>
                </Space>
                <Typography.Text type="secondary">
                  Ultimo ordine: {item.lastOrderDate ? new Date(item.lastOrderDate).toLocaleDateString('it-IT') : '—'}
                </Typography.Text>
                {canArchive && (item.status === 'EVASO' || item.status === 'NON_EVASO') ? (
                  <Button
                    size="small"
                    danger
                    ghost
                    loading={archivingItemId === item.id}
                    onClick={(event) => {
                      event.stopPropagation();
                      onArchiveItem?.(item);
                    }}
                  >
                    Archivia
                  </Button>
                ) : null}
              </Space>
            </Card>
          );
        })
      )}
    </Space>
  </Card>
);

export const PullPipelineBoard = ({
  columns,
  summary,
  metrics,
  loading,
  onItemClick,
  onArchiveItem,
  canArchive,
  archivingItemId,
  stageConfig,
  recentlyTransitioned,
  onTransitionSuccess,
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
          <Col key={column.status} xs={24} sm={12} lg={6}>
            <PullPipelineCard
              column={column}
              onItemClick={onItemClick}
              onArchiveItem={onArchiveItem}
              canArchive={canArchive}
              archivingItemId={archivingItemId}
              stageConfig={stageConfig}
              recentlyTransitioned={recentlyTransitioned}
              onTransitionSuccess={onTransitionSuccess}
            />
          </Col>
        ))}
      </Row>
    </Space>
  );
};
