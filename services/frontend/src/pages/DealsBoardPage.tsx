import { useState } from 'react';
import { App as AntApp, Card, Select, Space, Typography } from 'antd';
import { PipelineBoard } from '../components/PipelineBoard';
import { PullPipelineBoard } from '../components/PullPipelineBoard';
import { LeadQuickModal, type QuickViewTarget } from '../components/LeadQuickModal';
import { usePushPipelineBoard } from '../hooks/usePushPipelineBoard';
import { usePullPipelineBoard } from '../hooks/usePullPipelineBoard';
import type { PipelineType } from '../types';

const DealsBoardPage = () => {
  const [pipeline, setPipeline] = useState<PipelineType>('PUSH');
  const pushBoard = usePushPipelineBoard();
  const pullBoard = usePullPipelineBoard();
  const { message } = AntApp.useApp();
  const [quickView, setQuickView] = useState<QuickViewTarget | null>(null);

  const combinedError =
    pipeline === 'PUSH'
      ? pushBoard.error ?? pushBoard.summaryQuery.error ?? pushBoard.metricsQuery.error ?? pushBoard.moveMutation.error
      : pullBoard.error ?? pullBoard.summaryQuery.error ?? pullBoard.metricsQuery.error ?? pullBoard.updateStage.error;

  if (combinedError) {
    return (
      <Card>
        <Typography.Text type="danger">
          Errore nel caricamento pipeline: {String(combinedError)}
        </Typography.Text>
      </Card>
    );
  }

  const openQuickView = (target: QuickViewTarget | null) => {
    setQuickView(target);
  };

  const handleLeadClick = (leadId: string) => {
    const lead = (pushBoard.data ?? []).find((item) => item.id === leadId);
    if (lead) {
      openQuickView({ type: 'lead', entity: lead });
    }
  };

  const handlePullItemClick = (itemId: string) => {
    const item = (pullBoard.itemsQuery.data ?? []).find((entry) => entry.id === itemId);
    if (item) {
      openQuickView({ type: 'pull', entity: item });
    }
  };

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <Space align="center" style={{ justifyContent: 'space-between' }}>
        <Typography.Title level={3} style={{ margin: 0 }}>
          Gestione pipeline
        </Typography.Title>
        <Select<PipelineType>
          value={pipeline}
          onChange={(value) => setPipeline(value)}
          options={[
            { value: 'PUSH', label: 'Prospect PUSH' },
            { value: 'PULL', label: 'Clienti attivi PULL' },
          ]}
          style={{ minWidth: 220 }}
        />
      </Space>

      {pipeline === 'PUSH' ? (
        <PipelineBoard
          columns={pushBoard.columns}
          summary={pushBoard.summary}
          onLeadMove={pushBoard.onLeadMove}
          loading={pushBoard.isLoading}
          onLeadClick={handleLeadClick}
          onPromoteLead={(leadId) =>
            pushBoard
              .onPromoteLead(leadId)
              .then(() => message.success('Cliente promosso nella pipeline attivi'))
              .catch((error) => message.error(String(error)))
          }
          promotingLeadId={
            pushBoard.promoteMutation.isPending
              ? pushBoard.promoteMutation.variables?.leadId ?? null
              : null
          }
        />
      ) : (
        <PullPipelineBoard
          columns={pullBoard.columns}
          summary={pullBoard.summary}
          metrics={pullBoard.metrics}
          loading={pullBoard.isLoading}
          onStageChange={pullBoard.onStageChange}
          onItemClick={handlePullItemClick}
        />
      )}

      <LeadQuickModal open={!!quickView} target={quickView} onClose={() => openQuickView(null)} />
    </div>
  );
};

export default DealsBoardPage;
