import { Card, Typography } from 'antd';
import { PipelineBoard } from '../components/PipelineBoard';
import { usePipelineBoard } from '../hooks/usePipelineBoard';

const DealsBoardPage = () => {
  const {
    columns,
    summary,
    onLeadMove,
    isLoading,
    error,
    summaryQuery,
    metricsQuery,
    moveMutation,
  } = usePipelineBoard();

  const combinedError = error ?? summaryQuery.error ?? metricsQuery.error ?? moveMutation.error;

  if (combinedError) {
    return (
      <Card>
        <Typography.Text type="danger">
          Errore nel caricamento pipeline: {String(combinedError)}
        </Typography.Text>
      </Card>
    );
  }

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <Typography.Title level={3} style={{ margin: 0 }}>
        Pipeline vendite
      </Typography.Title>
      <PipelineBoard
        columns={columns}
        summary={summary}
        onLeadMove={onLeadMove}
        loading={isLoading}
      />
    </div>
  );
};

export default DealsBoardPage;
