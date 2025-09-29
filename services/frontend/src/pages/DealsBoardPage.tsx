import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  App,
  Button,
  Card,
  Col,
  Drawer,
  Form,
  Input,
  InputNumber,
  Row,
  Space,
  Statistic,
  Table,
  Tag,
  Timeline,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { CalendarOutlined, MailOutlined, PhoneOutlined, UserOutlined } from '@ant-design/icons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { PipelineBoard } from '../components';
import { usePipelineBoard, useContacts } from '../hooks';
import { Api } from '../lib';
import type {
  Contact,
  Lead,
  LeadStatus,
  PipelineColumn,
  PipelineMetricSnapshot,
} from '../types';
import { PIPELINE_STAGES } from '../types';
import { useAuth } from '../context/AuthContext';

interface LeadFormValues {
  notes?: string;
  probability?: number;
}

interface StageTableRow {
  status: LeadStatus;
  label: string;
  leadCount: number;
  totalValue: number;
  weightedValue: number;
  conversionRate: number;
}

const currencyFormatter = new Intl.NumberFormat('it-IT', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
});

const percentFormatter = new Intl.NumberFormat('it-IT', {
  style: 'percent',
  maximumFractionDigits: 0,
});

const statusColors: Record<LeadStatus, string> = {
  NEW: 'cyan',
  QUALIFY: 'geekblue',
  NEGOTIATE: 'purple',
  CONFIRM: 'orange',
  WON: 'green',
  LOST: 'red',
};

const formatCurrency = (value: number) => currencyFormatter.format(Math.round(value));

const formatDateTime = (value: string) =>
  new Date(value).toLocaleString('it-IT', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

export const DealsBoardPage = () => {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const { user, hasTerritoryAccess, activeTerritory } = useAuth();
  const pipeline = usePipelineBoard();
  const { contacts, isLoading: contactsLoading } = useContacts();
  const { isLoading, columns, summary, summaryQuery, pipelineMetrics, metricsQuery } = pipeline;

  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [leadForm] = Form.useForm<LeadFormValues>();

  const canViewLead = useCallback(
    (lead: Lead) => {
      if (lead.territory && !hasTerritoryAccess(lead.territory)) {
        return false;
      }
      if (activeTerritory !== 'ALL' && lead.territory && lead.territory !== activeTerritory) {
        return false;
      }
      if (user?.role === 'SALES_REP' && lead.ownerId !== user.id) {
        return false;
      }
      return true;
    },
    [activeTerritory, hasTerritoryAccess, user],
  );

  const boardColumns = useMemo<PipelineColumn[]>(
    () =>
      columns.map((column) => {
        const stageLeads = column.leads.filter(canViewLead);
        const totalValue = stageLeads.reduce<number>((sum, lead) => sum + (lead.value ?? 0), 0);
        return {
          ...column,
          leads: stageLeads,
          totalValue,
        } satisfies PipelineColumn;
      }),
    [columns, canViewLead],
  );

  const visibleLeads = useMemo<Lead[]>(
    () => boardColumns.flatMap((column) => column.leads),
    [boardColumns],
  );

  const selectedLead = useMemo<Lead | null>(
    () => visibleLeads.find((lead) => lead.id === selectedLeadId) ?? null,
    [visibleLeads, selectedLeadId],
  );

  const selectedContact = useMemo<Contact | undefined>(
    () => contacts.find((contact) => contact.id === selectedLead?.contactId),
    [contacts, selectedLead?.contactId],
  );

  useEffect(() => {
    if (!selectedLead) {
      leadForm.resetFields();
      return;
    }
    const stageDefinition = PIPELINE_STAGES.find((stage) => stage.status === selectedLead.status);
    const probability = selectedLead.probability ?? stageDefinition?.probability ?? 0;
    leadForm.setFieldsValue({
      notes: selectedLead.notes,
      probability: Math.round(probability * 100),
    });
  }, [selectedLead, leadForm]);

  const metricsByStage = useMemo(() => {
    const map = new Map<LeadStatus, PipelineMetricSnapshot>();
    if (Array.isArray(pipelineMetrics)) {
      pipelineMetrics.forEach((metric) => {
        map.set(metric.stage, metric);
      });
    }
    return map;
  }, [pipelineMetrics]);

  const stageTableData = useMemo<StageTableRow[]>(
    () =>
      boardColumns.map((column) => {
        const metric = metricsByStage.get(column.stage.status);
        const totalValue = metric?.totalValue ?? column.totalValue;
        const leadCount = metric?.leadCount ?? column.leads.length;
        const conversionRate = metric?.conversionRate ?? column.stage.probability;
        return {
          status: column.stage.status,
          label: column.stage.label,
          leadCount,
          totalValue,
          weightedValue: totalValue * column.stage.probability,
          conversionRate,
        } satisfies StageTableRow;
      }),
    [boardColumns, metricsByStage],
  );

  const totalLeads = summary?.totalLeads ?? visibleLeads.length;
  const weightedPipeline = summary?.weightedPipeline ?? stageTableData.reduce((sum, row) => sum + row.weightedValue, 0);
  const forecast = summary?.forecastNext90Days ?? weightedPipeline;

  const stageTableColumns: ColumnsType<StageTableRow> = [
    {
      title: 'Stage',
      dataIndex: 'label',
      key: 'label',
    },
    {
      title: 'Stato',
      dataIndex: 'status',
      key: 'status',
      render: (value: LeadStatus) => <Tag color={statusColors[value]}>{value}</Tag>,
    },
    {
      title: 'Lead',
      dataIndex: 'leadCount',
      key: 'leadCount',
      align: 'right',
    },
    {
      title: 'Valore',
      dataIndex: 'totalValue',
      key: 'totalValue',
      align: 'right',
      render: (value: number) => formatCurrency(value),
    },
    {
      title: 'Weighted',
      dataIndex: 'weightedValue',
      key: 'weightedValue',
      align: 'right',
      render: (value: number) => formatCurrency(value),
    },
    {
      title: 'Conversione',
      dataIndex: 'conversionRate',
      key: 'conversionRate',
      align: 'right',
      render: (value: number) => percentFormatter.format(value),
    },
  ];

  const updateStage = useMutation({
    mutationFn: async ({ leadId, stage }: { leadId: string; stage: LeadStatus }) =>
      Api.updateLeadStage(leadId, stage),
    onSuccess: async (updatedLead) => {
      queryClient.setQueryData<Lead[] | undefined>(['leads', undefined], (current) =>
        current ? current.map((lead) => (lead.id === updatedLead.id ? updatedLead : lead)) : current,
      );
      await Promise.allSettled([
        summaryQuery.refetch(),
        metricsQuery.refetch(),
        queryClient.invalidateQueries({ queryKey: ['leads'] }),
      ]);
      message.success('Stage aggiornato');
    },
    onError: () => {
      message.error('Impossibile aggiornare lo stage del lead');
    },
  });

  const updateLeadDetails = useMutation({
    mutationFn: async ({
      leadId,
      payload,
    }: {
      leadId: string;
      payload: { notes?: string; probability?: number };
    }) => Api.updateLead(leadId, payload),
    onSuccess: async (updatedLead) => {
      queryClient.setQueryData<Lead[] | undefined>(['leads', undefined], (current) =>
        current ? current.map((lead) => (lead.id === updatedLead.id ? updatedLead : lead)) : current,
      );
      await Promise.allSettled([
        summaryQuery.refetch(),
        metricsQuery.refetch(),
        queryClient.invalidateQueries({ queryKey: ['leads'] }),
      ]);
      message.success('Lead aggiornato');
    },
    onError: () => {
      message.error('Impossibile aggiornare i dettagli del lead');
    },
  });

  const handleLeadMove = (leadId: string, stage: LeadStatus) => {
    updateStage.mutate({ leadId, stage });
  };

  const handleLeadFormSubmit = (values: LeadFormValues) => {
    if (!selectedLead) {
      return;
    }
    const normalized = Math.min(100, Math.max(0, values.probability ?? 0));
    updateLeadDetails.mutate({
      leadId: selectedLead.id,
      payload: {
        notes: values.notes,
        probability: normalized / 100,
      },
    });
  };

  const boardLoading = isLoading || updateStage.isPending;

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <div>
        <Typography.Title level={3} style={{ marginBottom: 0 }}>
          Pipeline commerciale
        </Typography.Title>
        <Typography.Text type="secondary">
          {activeTerritory === 'ALL'
            ? 'Visualizzazione di tutti i territori accessibili.'
            : `Filtro territorio: ${activeTerritory}`}
        </Typography.Text>
      </div>

      <Row gutter={[16, 16]}>
        <Col xs={24} md={12} lg={8}>
          <Card loading={summaryQuery.isLoading}>
            <Statistic title="Lead attivi" value={totalLeads} />
          </Card>
        </Col>
        <Col xs={24} md={12} lg={8}>
          <Card loading={summaryQuery.isLoading}>
            <Statistic title="Pipeline ponderata" value={formatCurrency(weightedPipeline)} />
          </Card>
        </Col>
        <Col xs={24} md={12} lg={8}>
          <Card loading={summaryQuery.isLoading}>
            <Statistic title="Forecast 90 giorni" value={formatCurrency(forecast)} />
          </Card>
        </Col>
      </Row>

      <Card bodyStyle={{ padding: 0 }}>
        <PipelineBoard
          columns={boardColumns}
          loading={boardLoading}
          onLeadMove={handleLeadMove}
          onLeadClick={(leadId) => setSelectedLeadId(leadId)}
        />
      </Card>

      <Card title="Metriche per stage" loading={metricsQuery.isLoading || summaryQuery.isLoading}>
        <Table
          rowKey="status"
          dataSource={stageTableData}
          columns={stageTableColumns}
          pagination={false}
        />
      </Card>

      <Drawer
        width={520}
        open={Boolean(selectedLead)}
        destroyOnClose
        onClose={() => setSelectedLeadId(null)}
        title={selectedLead?.title}
      >
        {selectedLead ? (
          <Space direction="vertical" size="large" style={{ width: '100%' }}>
            <Space align="center">
              <Tag color={statusColors[selectedLead.status]}>{selectedLead.status}</Tag>
              <Typography.Text type="secondary">
                Aggiornato il {formatDateTime(selectedLead.updatedAt)}
              </Typography.Text>
            </Space>

            <Card size="small" title="Dettagli lead">
              <Space direction="vertical" size="small" style={{ width: '100%' }}>
                <Typography.Text strong>
                  Valore: {formatCurrency(selectedLead.value ?? 0)}
                </Typography.Text>
                {selectedLead.expectedCloseDate ? (
                  <Typography.Text>
                    <CalendarOutlined style={{ marginRight: 8 }} />
                    Chiusura prevista: {new Date(selectedLead.expectedCloseDate).toLocaleDateString('it-IT')}
                  </Typography.Text>
                ) : null}
                <Typography.Text>
                  <UserOutlined style={{ marginRight: 8 }} />
                  Owner: {selectedLead.ownerId}
                </Typography.Text>
                {selectedLead.reminder?.nextAt ? (
                  <Typography.Text>
                    Prossimo promemoria: {formatDateTime(selectedLead.reminder.nextAt)}
                  </Typography.Text>
                ) : null}
              </Space>
            </Card>

            <Card size="small" title="Contatto" loading={contactsLoading}>
              {selectedContact ? (
                <Space direction="vertical" size="small">
                  <Typography.Text strong>
                    {selectedContact.firstName} {selectedContact.lastName}
                  </Typography.Text>
                  {selectedContact.company ? (
                    <Typography.Text type="secondary">{selectedContact.company}</Typography.Text>
                  ) : null}
                  {selectedContact.email ? (
                    <Typography.Text>
                      <MailOutlined style={{ marginRight: 8 }} />
                      {selectedContact.email}
                    </Typography.Text>
                  ) : null}
                  {selectedContact.phone ? (
                    <Typography.Text>
                      <PhoneOutlined style={{ marginRight: 8 }} />
                      {selectedContact.phone}
                    </Typography.Text>
                  ) : null}
                </Space>
              ) : (
                <Typography.Text type="secondary">Contatto non disponibile</Typography.Text>
              )}
            </Card>

            <Card size="small" title="Timeline">
              {selectedLead.timeline && selectedLead.timeline.length > 0 ? (
                <Timeline
                  items={selectedLead.timeline.map((event) => ({
                    key: event.id,
                    children: (
                      <Space direction="vertical" size={2} style={{ width: '100%' }}>
                        <Typography.Text strong>{event.summary}</Typography.Text>
                        <Typography.Text type="secondary">
                          {formatDateTime(event.at)} · {event.channel}
                        </Typography.Text>
                      </Space>
                    ),
                  }))}
                />
              ) : (
                <Typography.Text type="secondary">Nessuna attività registrata</Typography.Text>
              )}
            </Card>

            <Card size="small" title="Aggiorna note">
              <Form<LeadFormValues>
                form={leadForm}
                layout="vertical"
                onFinish={handleLeadFormSubmit}
              >
                <Form.Item
                  name="probability"
                  label="Probabilità di chiusura (%)"
                  rules={[{ type: 'number', min: 0, max: 100 }]}
                >
                  <InputNumber min={0} max={100} step={5} style={{ width: '100%' }} />
                </Form.Item>
                <Form.Item name="notes" label="Note interne">
                  <Input.TextArea rows={4} placeholder="Aggiorna le note del lead" />
                </Form.Item>
                <Form.Item>
                  <Space>
                    <Button onClick={() => leadForm.resetFields()} disabled={updateLeadDetails.isPending}>
                      Reimposta
                    </Button>
                    <Button type="primary" htmlType="submit" loading={updateLeadDetails.isPending}>
                      Salva modifiche
                    </Button>
                  </Space>
                </Form.Item>
              </Form>
            </Card>
          </Space>
        ) : null}
      </Drawer>
    </Space>
  );
};
