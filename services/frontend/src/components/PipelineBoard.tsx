import { useState } from 'react';
import { DndContext, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import type { DragEndEvent, DragStartEvent } from '@dnd-kit/core';
import { Col, Empty, Row, Skeleton } from 'antd';
import type { LeadStatus, PipelineColumn } from '../types';
import { KanbanColumn } from './KanbanColumn';

interface PipelineBoardProps {
  columns: PipelineColumn[];
  loading?: boolean;
  onLeadMove?: (leadId: string, newStatus: LeadStatus) => void;
  onLeadClick?: (leadId: string) => void;
}

export const PipelineBoard = ({ columns, loading, onLeadMove, onLeadClick }: PipelineBoardProps) => {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }));
  const [activeLeadId, setActiveLeadId] = useState<string | null>(null);

  if (!loading && columns.every((column) => column.leads.length === 0)) {
    return <Empty description="Nessun lead in pipeline" />;
  }

  const handleDragStart = (event: DragStartEvent) => {
    setActiveLeadId(event.active.id as string);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveLeadId(null);
    if (!event.over || !onLeadMove) {
      return;
    }

    const newStatus = event.over.id as LeadStatus | undefined;
    const originStatus = event.active.data.current?.status as LeadStatus | undefined;
    const leadId = event.active.id as string;

    if (!newStatus || originStatus === newStatus) {
      return;
    }

    onLeadMove(leadId, newStatus);
  };

  return (
    <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
      <Row gutter={[16, 16]}>
        {columns.map((column) => (
          <Col key={column.stage.status} xs={24} sm={12} lg={6} xl={6}>
            {loading ? (
              <Skeleton active paragraph={{ rows: 6 }} />
            ) : (
              <KanbanColumn
                column={column}
                loading={loading}
                activeLeadId={activeLeadId}
                onLeadClick={onLeadClick}
              />
            )}
          </Col>
        ))}
      </Row>
    </DndContext>
  );
};
