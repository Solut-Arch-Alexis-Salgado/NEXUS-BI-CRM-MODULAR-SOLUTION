import { useMemo } from 'react';
import { App, Card, Col, Row, Space, Statistic, Table, Typography } from 'antd';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Contact, Lead, LeadStatus, PipelineColumn } from '../types';
import { PipelineBoard } from '../components';
import { useContacts, usePipelineBoard } from '../hooks';
import { Api } from '../lib';
import { useAuth } from '../context/AuthContext';

const statusLabel: Record<LeadStatus, string> = {
  NEW: 'Nuovi Lead',
  CONTACTED: 'Contatto Iniziale',
  QUALIFIED: 'Qualificati',
  PROPOSAL_SENT: 'Proposta Inviata',
  NEGOTIATION: 'Negoziazione',
  WON: 'Vinti',
  LOST: 'Persi',
};

interface LeadMovePayload {
  leadId: string;
  status: LeadStatus;
}

interface StageMetric {
  stage: LeadStatus;
  stageLabel: string;
  leadCount: number;
  totalValue: number;
  conversionRate: number;
}

export const DealsBoardPage = () => {
  const { columns, isLoading } = usePipelineBoard();
  const { contacts } = useContacts();
  const { user, activeTerritory, hasTerritoryAccess } = useAuth();
  const queryClient = useQueryClient();
  const { message } = App.useApp();

  const contactsById = useMemo(() => {
    return new Map<string, Contact>(
      contacts.map((contact: Contact) => [contact.id, contact] as const)
    );
  }, [contacts]);

  const filteredColumns = useMemo<PipelineColumn[]>(() => {
    return columns.map((column: PipelineColumn) => {
      const filteredLeads: Lead[] = column.leads.filter((lead: Lead) => {
        const contact = contactsById.get(lead.contactId);
        if (!contact) {
          return false;
        }
        if (!hasTerritoryAccess(contact.territory)) {
          return false;
        }
        if (activeTerritory !== 'ALL' && contact.territory !== activeTerritory) {
          return false;
        }
        if (user?.role === 'SALES_REP' && lead.ownerId !== user.id) {
          return false;
        }
        return true;
      });
      const totalValue = filteredLeads.reduce((sum: number, lead: Lead) => sum + (lead.value ?? 0), 0);
      return {
        ...column,
        leads: filteredLeads,
        totalValue,
      } satisfies PipelineColumn;
    });
  }, [columns, contactsById, hasTerritoryAccess, activeTerritory, user]);

  const boardMetrics = useMemo(() => {
    const totalLeads = filteredColumns.reduce(
      (sum: number, column: PipelineColumn) => sum + column.leads.length,
      0
    );
    const weightedPipeline = filteredColumns.reduce(
      (sum: number, column: PipelineColumn) =>
        sum +
        column.leads.reduce(
          (leadSum: number, lead: Lead) =>
            leadSum + (lead.value ?? 0) * (lead.probability ?? column.stage.probability),
          0
        ),
      0
    );
    const forecast = filteredColumns.reduce(
      (sum: number, column: PipelineColumn) =>
        sum + column.leads.reduce((leadSum: number, lead: Lead) => leadSum + (lead.value ?? 0), 0),
      0
    );
    return { totalLeads, weightedPipeline, forecast };
  }, [filteredColumns]);

  const stageMetrics = useMemo<StageMetric[]>(
    () =>
      filteredColumns.map((column: PipelineColumn) => ({
        stage: column.stage.status,
        stageLabel: statusLabel[column.stage.status],
        leadCount: column.leads.length,
        totalValue: column.leads.reduce(
          (sum: number, lead: Lead) => sum + (lead.value ?? 0),
          0
        ),
        conversionRate: column.stage.probability,
      })),
    [filteredColumns]
  );

  const updateStatus = useMutation({
    mutationFn: ({ leadId, status }: LeadMovePayload) => Api.updateLeadStatus(leadId, status),
    onSuccess: (updatedLead: Lead) => {
      queryClient.setQueryData<Lead[] | undefined>(['leads', undefined], (current: Lead[] | undefined) => {
        if (!current) {
          return current;
        }
        return current.map((lead: Lead) =>
          lead.id === updatedLead.id ? { ...lead, ...updatedLead } : lead
        );
      });
      message.success(`Lead aggiornato in ${statusLabel[updatedLead.status]}`);
    },
    onError: () => {
      message.error('Impossibile aggiornare lo stato del lead');
    },
  });

  const handleLeadMove = (leadId: string, status: LeadStatus) => {
    if (updateStatus.isPending) {
      return;
    }
    updateStatus.mutate({ leadId, status });
  };

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <Typography.Title level={3}>Pipeline commerciale</Typography.Title>

      <Row gutter={[16, 16]}>
        <Col xs={24} md={8}>
          <Card>
            <Statistic title="Lead attivi" value={boardMetrics.totalLeads} suffix="lead" />
          </Card>
        </Col>
        <Col xs={24} md={8}>
          <Card>
            <Statistic
              title="Pipeline ponderata"
              value={boardMetrics.weightedPipeline}
              precision={0}
              prefix="€"
            />
          </Card>
        </Col>
        <Col xs={24} md={8}>
          <Card>
            <Statistic title="Forecast" value={boardMetrics.forecast} precision={0} prefix="€" />
          </Card>
        </Col>
      </Row>

      <PipelineBoard columns={filteredColumns} loading={isLoading} onLeadMove={handleLeadMove} />

      <Card title="Metriche per fase">
        <Table
          dataSource={stageMetrics}
          pagination={false}
          columns={[
            { title: 'Fase', dataIndex: 'stageLabel', key: 'stageLabel' },
            { title: 'Lead', dataIndex: 'leadCount', key: 'leadCount' },
            {
              title: 'Valore',
              dataIndex: 'totalValue',
              key: 'totalValue',
              render: (value: number) => `€${value.toLocaleString('it-IT', { maximumFractionDigits: 0 })}`,
            },
            {
              title: 'Probabilità',
              dataIndex: 'conversionRate',
              key: 'conversionRate',
              render: (value: number) => `${Math.round(value * 100)}%`,
            },
          ]}
          rowKey={(record: StageMetric) => record.stage}
        />
      </Card>
    </Space>
  );
};
