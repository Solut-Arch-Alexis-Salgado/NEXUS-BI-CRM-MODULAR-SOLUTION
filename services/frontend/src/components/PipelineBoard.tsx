import { Row, Col, Empty, Skeleton } from 'antd';
import type { PipelineColumn } from '../types';
import { KanbanColumn } from './KanbanColumn';

interface PipelineBoardProps {
  columns: PipelineColumn[];
  loading?: boolean;
}

export const PipelineBoard = ({ columns, loading }: PipelineBoardProps) => {
  if (!loading && columns.every((column) => column.leads.length === 0)) {
    return <Empty description="Nessun lead in pipeline" />;
  }

  return (
    <Row gutter={[16, 16]}>
      {columns.map((column) => (
        <Col key={column.stage.status} xs={24} sm={12} lg={6} xl={6}>
          {loading ? (
            <Skeleton active paragraph={{ rows: 6 }} />
          ) : (
            <KanbanColumn column={column} />
          )}
        </Col>
      ))}
    </Row>
  );
};
