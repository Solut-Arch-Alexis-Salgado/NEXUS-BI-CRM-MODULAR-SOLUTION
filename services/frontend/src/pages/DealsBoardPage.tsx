import { useMemo, useState } from 'react';
import {
  Alert,
  App,
  Button,
  Card,
  Col,
  DatePicker,
  Divider,
  Drawer,
  Form,
  Input,
  Row,
  Select,
  Space,
  Statistic,
  Table,
  Tag,
  Timeline,
  Typography,
} from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import dayjs, { Dayjs } from 'dayjs';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type {
  Contact,
  Lead,
  LeadStatus,
  PipelineColumn,
  SalesStageDefinition,
} from '../types';
import { PIPELINE_STAGES } from '../types';
import { PipelineBoard } from '../components';
import { useContacts, usePipelineBoard } from '../hooks';
import { Api } from '../lib';
import type { CreateLeadPayload, LeadPatchPayload } from '../lib';
import { useAuth } from '../context/AuthContext';

const statusLabel: Record<LeadStatus, string> = {
  NEW: 'Nuovi',
  QUALIFY: 'Qualifica',
  NEGOTIATE: 'Negoziazione',
  CONFIRM: 'Conferma',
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
  const { columns, isLoading, data: leadsData, refetch } = usePipelineBoard();
  const { contacts } = useContacts();
  const { user, activeTerritory, hasTerritoryAccess } = useAuth();
  const queryClient = useQueryClient();
  const { message } = App.useApp();
  const [createDrawerOpen, setCreateDrawerOpen] = useState(false);
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [createForm] = Form.useForm<{ contactId: string; title: string; amount: number; notes?: string }>();
  const [detailForm] = Form.useForm<{ notes?: string; reminder?: Dayjs | null; stage?: LeadStatus }>();
  const [timelineForm] = Form.useForm<{ at: Dayjs; channel: 'CALL' | 'MESSAGE' | 'VISIT' | 'EMAIL'; summary: string }>();

  const contactsById = useMemo(() => {
    return new Map<string, Contact>(contacts.map((contact) => [contact.id, contact] as const));
  }, [contacts]);

  const allowedContacts = useMemo(() => {
    if (!user) {
      return [] as Contact[];
    }
    if (user.role === 'SALES_REP') {
      return contacts.filter((contact) => contact.ownerId === user.id);
    }
    return contacts;
  }, [contacts, user]);

  const leadContactOptions = useMemo(
    () =>
      allowedContacts.map((contact) => ({
        value: contact.id,
        label: `${contact.firstName} ${contact.lastName} (${contact.territory})`,
      })),
    [allowedContacts],
  );

  const selectedLead = useMemo(() => {
    if (!selectedLeadId) {
      return undefined;
    }
    return leadsData?.find((lead) => lead.id === selectedLeadId);
  }, [leadsData, selectedLeadId]);

  const currentStageDefinition: SalesStageDefinition | undefined = selectedLead
    ? PIPELINE_STAGES.find((stage) => stage.status === (selectedLead.stage ?? selectedLead.status))
    : undefined;

  const createLeadMutation = useMutation({
    mutationFn: async (values: { contactId: string; title: string; amount: number; notes?: string }) => {
      const contact = contactsById.get(values.contactId);
      if (!contact) {
        throw new Error('Contatto non trovato');
      }
      const payload: CreateLeadPayload = {
        contactId: contact.id,
        ownerId: contact.ownerId,
        territory: contact.territory,
        title: values.title,
        amount: values.amount,
        notes: values.notes,
      };
      return Api.createLead(payload);
    },
    onSuccess: (lead) => {
      message.success('Lead creato con successo');
      createForm.resetFields();
      setCreateDrawerOpen(false);
      queryClient.invalidateQueries({ queryKey: ['leads'] });
      queryClient.invalidateQueries({ queryKey: ['pipeline'] });
      setSelectedLeadId(lead.id);
    },
    onError: () => {
      message.error('Impossibile creare il lead');
    },
  });

  const filteredColumns = useMemo<PipelineColumn[]>(() => {
    return columns.map((column) => {
      const filteredLeads = column.leads.filter((lead) => {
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
      const totalValue = filteredLeads.reduce((sum, lead) => sum + (lead.value ?? 0), 0);
      return {
        ...column,
        leads: filteredLeads,
        totalValue,
      } satisfies PipelineColumn;
    });
  }, [columns, contactsById, hasTerritoryAccess, activeTerritory, user]);

  const boardMetrics = useMemo(() => {
    const totalLeads = filteredColumns.reduce((sum, column) => sum + column.leads.length, 0);
    const weightedPipeline = filteredColumns.reduce(
      (sum, column) =>
        sum +
        column.leads.reduce(
          (leadSum, lead) => leadSum + (lead.value ?? 0) * (lead.probability ?? column.stage.probability),
          0,
        ),
      0,
    );
    const forecast = filteredColumns.reduce(
      (sum, column) => sum + column.leads.reduce((leadSum, lead) => leadSum + (lead.value ?? 0), 0),
      0,
    );
    return { totalLeads, weightedPipeline, forecast };
  }, [filteredColumns]);

  const stageMetrics = useMemo<StageMetric[]>(
    () =>
      filteredColumns.map((column) => ({
        stage: column.stage.status,
        stageLabel: statusLabel[column.stage.status],
        leadCount: column.leads.length,
        totalValue: column.leads.reduce((sum, lead) => sum + (lead.value ?? 0), 0),
        conversionRate: column.stage.probability,
      })),
    [filteredColumns],
  );

  const updateStatus = useMutation({
    mutationFn: ({ leadId, status }: LeadMovePayload) => Api.updateLeadStage(leadId, status),
    onSuccess: (updatedLead: Lead) => {
      message.success(`Lead aggiornato in ${statusLabel[updatedLead.status]}`);
      queryClient.invalidateQueries({ queryKey: ['leads'] });
      queryClient.invalidateQueries({ queryKey: ['pipeline'] });
      refetch();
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

  const updateLeadMutation = useMutation({
    mutationFn: ({ leadId, payload }: { leadId: string; payload: LeadPatchPayload }) =>
      Api.updateLead(leadId, payload),
    onSuccess: (lead) => {
      message.success('Lead aggiornato');
      queryClient.invalidateQueries({ queryKey: ['leads'] });
      queryClient.invalidateQueries({ queryKey: ['pipeline'] });
      detailForm.setFieldsValue({
        notes: lead.notes,
        reminder: lead.reminder?.nextAt ? dayjs(lead.reminder.nextAt) : null,
        stage: lead.stage ?? lead.status,
      });
    },
    onError: () => message.error('Aggiornamento lead non riuscito'),
  });

  const handleLeadClick = (leadId: string) => {
    setSelectedLeadId(leadId);
    const lead = leadsData?.find((item) => item.id === leadId);
    if (lead) {
      detailForm.setFieldsValue({
        notes: lead.notes,
        reminder: lead.reminder?.nextAt ? dayjs(lead.reminder.nextAt) : null,
        stage: lead.stage ?? lead.status,
      });
    }
  };

  const handleSaveNotes = (values: { notes?: string; reminder?: Dayjs | null; stage?: LeadStatus }) => {
    if (!selectedLeadId) {
      return;
    }
    updateLeadMutation.mutate({
      leadId: selectedLeadId,
      payload: {
        notes: values.notes,
        reminder: values.reminder
          ? { nextAt: values.reminder.toISOString(), snoozedUntil: null }
          : { nextAt: null, snoozedUntil: null },
        stage: values.stage,
      },
    });
  };

  const handleAddTimeline = (values: { at: Dayjs; channel: 'CALL' | 'MESSAGE' | 'VISIT' | 'EMAIL'; summary: string }) => {
    if (!selectedLead || !selectedLeadId) {
      return;
    }
    const event = {
      id: `ev_${Math.random().toString(36).slice(2, 8)}`,
      at: values.at.toISOString(),
      channel: values.channel,
      summary: values.summary,
    } as Lead['timeline'][number];
    const timeline = [...(selectedLead.timeline ?? []), event];
    updateLeadMutation.mutate({ leadId: selectedLeadId, payload: { timeline } });
    timelineForm.resetFields();
  };

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <Space align="center" style={{ justifyContent: 'space-between', width: '100%' }}>
        <Typography.Title level={3} style={{ marginBottom: 0 }}>
          Pipeline commerciale
        </Typography.Title>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreateDrawerOpen(true)}>
          Nuovo lead
        </Button>
      </Space>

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

      <PipelineBoard
        columns={filteredColumns}
        loading={isLoading}
        onLeadMove={handleLeadMove}
        onLeadClick={handleLeadClick}
      />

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

      <Drawer
        title="Nuovo lead"
        width={420}
        open={createDrawerOpen}
        onClose={() => setCreateDrawerOpen(false)}
        destroyOnClose
      >
        <Form layout="vertical" form={createForm} onFinish={(values) => createLeadMutation.mutate(values)}>
          <Form.Item name="contactId" label="Contatto" rules={[{ required: true, message: 'Seleziona un contatto' }]}>
            <Select showSearch placeholder="Seleziona contatto" options={leadContactOptions} />
          </Form.Item>
          <Form.Item name="title" label="Titolo" rules={[{ required: true, message: 'Inserisci un titolo' }]}>
            <Input />
          </Form.Item>
          <Form.Item name="amount" label="Valore previsto" rules={[{ required: true, message: 'Inserisci il valore' }]}>
            <Input type="number" min={0} step={100} prefix="€" />
          </Form.Item>
          <Form.Item name="notes" label="Note">
            <Input.TextArea rows={4} />
          </Form.Item>
          <Space style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <Button onClick={() => setCreateDrawerOpen(false)}>Annulla</Button>
            <Button type="primary" htmlType="submit" loading={createLeadMutation.isPending}>
              Crea lead
            </Button>
          </Space>
        </Form>
      </Drawer>

      <Drawer
        title={selectedLead ? selectedLead.title : 'Dettaglio lead'}
        width={520}
        open={Boolean(selectedLead)}
        onClose={() => setSelectedLeadId(null)}
        destroyOnClose
      >
        {selectedLead ? (
          <Space direction="vertical" size="large" style={{ width: '100%' }}>
            <Alert
              message={`Stato attuale: ${statusLabel[selectedLead.stage ?? selectedLead.status]}`}
              description={currentStageDefinition?.description}
              type="info"
              showIcon
            />
            <Form
              form={detailForm}
              layout="vertical"
              initialValues={{ stage: selectedLead.stage ?? selectedLead.status }}
              onFinish={handleSaveNotes}
            >
              <Form.Item name="stage" label="Avanza fase">
                <Select
                  options={PIPELINE_STAGES.map((stage) => ({ value: stage.status, label: statusLabel[stage.status] }))}
                />
              </Form.Item>
              <Form.Item name="notes" label="Note">
                <Input.TextArea rows={4} placeholder="Aggiungi dettagli o prossimi step" />
              </Form.Item>
              <Form.Item name="reminder" label="Reminder">
                <DatePicker showTime allowClear style={{ width: '100%' }} placeholder="Nessun reminder" />
              </Form.Item>
              <Space style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <Button htmlType="submit" type="primary" loading={updateLeadMutation.isPending}>
                  Salva aggiornamenti
                </Button>
              </Space>
            </Form>

            <Divider orientation="left">Timeline</Divider>
            <Timeline mode="left">
              {(selectedLead.timeline ?? []).map((event) => (
                <Timeline.Item key={event.id} label={new Date(event.at).toLocaleString('it-IT')}>
                  <Tag color="purple">{event.channel}</Tag> {event.summary}
                </Timeline.Item>
              ))}
            </Timeline>
            <Form form={timelineForm} layout="vertical" onFinish={handleAddTimeline}>
              <Form.Item name="at" label="Data evento" rules={[{ required: true, message: 'Inserisci la data' }]}>
                <DatePicker showTime style={{ width: '100%' }} />
              </Form.Item>
              <Form.Item name="channel" label="Canale" rules={[{ required: true, message: 'Seleziona un canale' }]}>
                <Select options={['CALL', 'MESSAGE', 'VISIT', 'EMAIL'].map((value) => ({ value, label: value }))} />
              </Form.Item>
              <Form.Item name="summary" label="Descrizione" rules={[{ required: true, message: 'Inserisci un riepilogo' }]}>
                <Input />
              </Form.Item>
              <Button type="dashed" htmlType="submit" block icon={<PlusOutlined />} loading={updateLeadMutation.isPending}>
                Aggiungi evento
              </Button>
            </Form>
          </Space>
        ) : null}
      </Drawer>
    </Space>
  );
};
