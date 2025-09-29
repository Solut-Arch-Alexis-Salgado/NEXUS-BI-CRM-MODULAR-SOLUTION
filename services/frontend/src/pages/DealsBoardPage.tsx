import { Card, Typography } from 'antd';
import { PipelineBoard } from '../components/PipelineBoard';
import { usePipelineBoard } from '../hooks/usePipelineBoard';

const DealsBoardPage = () => {
  const {
    columns,
    summary,
    onDragEnd,
    isLoading,
    error,
  } = usePipelineBoard();

  if (error) {
    return (
      <Card>
        <Typography.Text type="danger">
          Errore nel caricamento pipeline: {String(error)}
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
        onDragEnd={onDragEnd}
        loading={isLoading}
      />
    </div>
  );
};

export default DealsBoardPage;
