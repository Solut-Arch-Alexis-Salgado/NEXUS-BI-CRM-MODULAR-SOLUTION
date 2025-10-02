import { useState } from 'react';
import { DndContext, MouseSensor, TouchSensor, useSensor, useSensors } from '@dnd-kit/core';
import type { DragEndEvent, DragStartEvent } from '@dnd-kit/core';
import { Col, Empty, Row, Skeleton, Typography } from 'antd';
import type { Lead, LeadStatus, PipelineColumn, PipelineSummary } from '../types';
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
  canTransition?: boolean;
}
const formatCurrency = (value: number) => `€${value.toLocaleString('it-IT', { maximumFractionDigits: 0 })}`;

export const PipelineBoard = ({
  columns,
  summary,
  loading,
  onLeadMove,
  onLeadClick,
  onPromoteLead,
  onArchiveLead,
  promotingLeadId,
  archivingLeadId,
  canArchive,
  canTransition = true,
}: PipelineBoardProps) => {
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { pressDelay: 150, activationConstraint: { tolerance: 5 } }),
  );
  const [activeLeadId, setActiveLeadId] = useState<string | null>(null);

  if (!loading && columns.every((column) => column.leads.length === 0)) {
    return <Empty description="Nessun lead in pipeline" />;
  }

  const handleDragStart = (event: DragStartEvent) => {
    if (!canTransition) {
      return;
    }
    setActiveLeadId(event.active.id as string);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    if (!canTransition) {
      setActiveLeadId(null);
      return;
    }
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
                activeLeadId={activeLeadId}
                onLeadClick={onLeadClick}
                onPromoteLead={onPromoteLead}
                onArchiveLead={onArchiveLead}
                promotingLeadId={promotingLeadId ?? null}
                archivingLeadId={archivingLeadId ?? null}
                canArchive={canArchive}
                canTransition={canTransition}
              />
            )}
          </Col>
        ))}
      </Row>
    </DndContext>
  );
};
