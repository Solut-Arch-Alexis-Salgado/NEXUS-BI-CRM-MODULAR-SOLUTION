import { PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import {
  App,
  Button,
  Card,
  Col,
  Form,
  Input,
  Modal,
  Row,
  Select,
  Segmented,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import { isAxiosError } from 'axios';
import type { ColumnsType } from 'antd/es/table';
import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { useContacts } from '../hooks';
import type {
  Contact,
  Lead,
  PipelineType,
  PullPipelineItem,
  Territory,
  SalesStageDefinition,
} from '../types';
import { Api } from '../lib';
import { formatDateIt } from '../lib/format';
import { ClientCard, LeadQuickModal, type QuickViewTarget } from '../components';
import type { ContactFilters, PaginatedContacts } from '../lib';
import { useAuth } from '../context/AuthContext';
import { PIPELINE_PULL_COLUMNS, PIPELINE_PUSH_STAGES } from '../types';
import { stageCodeToLabel } from '../lib';
import { normalizeStageToFE } from '../domain/pipeline/rules';

interface CreateContactForm {
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
  companyName?: string;
  territory: Territory;
  region?: string;
  tags?: string[];
}

type SimpleOption = { value: string; label: string };

const ContactsPage = () => {
  const { contacts, isLoading, filters, setFilters, data } = useContacts();
  const { user, hasTerritoryAccess, activeTerritory, allowedTerritories } = useAuth();
  const [modalOpen, setModalOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'cards' | 'list'>('cards');
  const [pipelineModal, setPipelineModal] = useState<{ open: boolean; contact: Contact | null }>(
    { open: false, contact: null },
  );
  const [quickView, setQuickView] = useState<QuickViewTarget | null>(null);
  const [form] = Form.useForm<CreateContactForm>();
  const [filtersForm] = Form.useForm<ContactFilters>();
  const [pipelineForm] = Form.useForm<{ pipeline: PipelineType; stage: string; note?: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { message } = App.useApp();

  useEffect(() => {
    const territoryFilter = activeTerritory === 'ALL' ? undefined : activeTerritory;
    if (filters.territory === territoryFilter) {
      return;
    }
    setFilters((previous) => ({
      ...previous,
      territory: territoryFilter,
    }));
  }, [activeTerritory, filters.territory, setFilters]);

  useEffect(() => {
    filtersForm.setFieldsValue({
      q: filters.q,
      region: filters.region,
      province: filters.province,
      tags: filters.tags,
      segment: filters.segment,
      clusterClienti: filters.clusterClienti,
      clusterProdotti: filters.clusterProdotti,
      ownerId: filters.ownerId,
    });
  }, [filters, filtersForm]);

  const createContact = useMutation({
    mutationFn: (payload: Partial<Contact>) => Api.createContact(payload),
    onSuccess: (created: Contact) => {
      queryClient.setQueryData<Contact[] | undefined>(
        ['contacts'],
        (current: Contact[] | undefined) => (current ? [created, ...current] : [created])
      );
      message.success('Contatto creato (201)');
      setModalOpen(false);
      form.resetFields();
    },
    onError: () => {
      message.error('Errore durante la creazione del contatto');
    },
  });

  const addToPipeline = useMutation({
    mutationFn: async ({
      contact,
      pipeline,
      stage,
      note,
    }: {
      contact: Contact;
      pipeline: PipelineType;
      stage: string;
      note?: string;
    }) => {
      if (!user) {
        throw new Error('Utente non autenticato');
      }
      return await Api.createContactMembership(contact.id, {
        pipeline,
        stage,
        note: note?.trim() ? note.trim() : undefined,
      });
    },
    onSuccess: (response, variables) => {
      if (response.lead) {
        const lead = response.lead;
        queryClient.setQueryData<Lead[] | undefined>(['leads'], (current) => {
          const base = current ?? [];
          const filtered = base.filter((item) => item.id !== lead.id);
          return [lead, ...filtered];
        });
        queryClient.invalidateQueries({ queryKey: ['pipeline', 'summary', 'PUSH'] });
        queryClient.invalidateQueries({ queryKey: ['pipeline', 'metrics', 'PUSH'] });
      }
      if (response.pullItem) {
        const pullItem = response.pullItem;
        queryClient.setQueryData<PullPipelineItem[] | undefined>(['pipeline', 'items', 'PULL'], (current) => {
          const base = current ?? [];
          const filtered = base.filter((item) => item.id !== pullItem.id);
          return [pullItem, ...filtered];
        });
        queryClient.invalidateQueries({ queryKey: ['pipeline', 'summary', 'PULL'] });
        queryClient.invalidateQueries({ queryKey: ['pipeline', 'metrics', 'PULL'] });
      }
      queryClient.setQueryData<PaginatedContacts | undefined>(['contacts'], (current) => {
        if (!current) {
          return current;
        }
        return {
          ...current,
          items: current.items.map((item) =>
            item.id === variables.contact.id
              ? {
                  ...item,
                  isActive: response.pipeline === 'PULL' ? true : item.isActive,
                  closedReason: null,
                  closedNote: null,
                }
              : item,
          ),
        };
      });
      queryClient.setQueryData(['membership', variables.contact.id], response);
      const pipelineLabel = response.pipeline === 'PULL' ? 'Pipeline PULL' : 'Pipeline PUSH';
      const stageLabel = stageCodeToLabel(response.stage ?? variables.stage);
      message.success(`Aggiunto a ${pipelineLabel} • ${stageLabel}`);
    },
    onError: (error: unknown, variables) => {
      if (isAxiosError(error) && error.response?.status === 409) {
        const code = (error.response.data as { code?: string } | undefined)?.code;
        if (code === 'ALREADY_IN_PIPELINE') {
          message.info('Il contatto è già presente nella pipeline selezionata.');
          queryClient.invalidateQueries({ queryKey: ['membership', variables.contact.id] });
          return;
        }
      }
      message.error('Impossibile aggiungere il contatto alla pipeline');
    },
  });

  const filteredContacts = useMemo<Contact[]>(() => {
    return contacts.filter((contact: Contact) => {
      if (!hasTerritoryAccess(contact.territory)) {
        return false;
      }
      if (activeTerritory !== 'ALL' && contact.territory !== activeTerritory) {
        return false;
      }
      if (user?.role === 'SALES_REP') {
        return contact.ownerId === user.id;
      }
      return true;
    });
  }, [contacts, hasTerritoryAccess, activeTerritory, user]);

  const defaultStageByPipeline: Record<PipelineType, string> = useMemo(
    () => ({
      PUSH: 'NUOVI',
      PULL: 'NUOVO_ORDINE',
    }),
    [],
  );

  const pushStageOptions = useMemo<SimpleOption[]>(
    () =>
      PIPELINE_PUSH_STAGES.map((stage: SalesStageDefinition) => ({
        value: String(stage.status),
        label: stage.label,
      })),
    [],
  );

  const pullStageOptions = useMemo<SimpleOption[]>(
    () => PIPELINE_PULL_COLUMNS.map((column) => ({ value: String(column.status), label: column.label })),
    [],
  );

  const stageOptionsByPipeline = useMemo<Record<PipelineType, SimpleOption[]>>(
    () => ({
      PUSH: pushStageOptions,
      PULL: pullStageOptions,
    }),
    [pullStageOptions, pushStageOptions],
  );

  const openPipelineDialog = (contact: Contact) => {
    const suggestedPipeline = contact.isActive ? 'PULL' : 'PUSH';
    const defaultStage = defaultStageByPipeline[suggestedPipeline];
    setPipelineModal({ open: true, contact });
    pipelineForm.setFieldsValue({ pipeline: suggestedPipeline, stage: defaultStage });
  };

  const closePipelineDialog = () => {
    setPipelineModal({ open: false, contact: null });
    pipelineForm.resetFields();
  };

  const openTimelineModal = (contact: Contact) => {
    setQuickView({ type: 'contact', entity: contact });
  };

  const closeTimelineModal = () => {
    setQuickView(null);
  };

  const handlePipelineSubmit = async () => {
    const values = await pipelineForm.validateFields();
    if (!pipelineModal.contact) {
      return;
    }
    await addToPipeline.mutateAsync({
      contact: pipelineModal.contact,
      pipeline: values.pipeline,
      stage: values.stage,
      note: values.note,
    });
    closePipelineDialog();
  };

  const handleCreate = (values: CreateContactForm) => {
    if (!user) {
      message.error('Utente non autenticato');
      return;
    }
    createContact.mutate({
      ...values,
      ownerId: user.id,
    });
  };

  const territoryOptions = useMemo(() => {
    const unique = Array.from(new Set<Territory>(allowedTerritories));
    return unique.map((territory) => ({ value: territory, label: territory }));
  }, [allowedTerritories]);

  const rawContacts = data?.items ?? [];

  const regions = useMemo(() => Array.from(new Set(rawContacts.map((item) => item.region).filter(Boolean))) as string[], [rawContacts]);
  const provinces = useMemo(
    () => Array.from(new Set(rawContacts.map((item) => item.province).filter(Boolean))) as string[],
    [rawContacts],
  );
  const tagOptions = useMemo(() => Array.from(new Set(rawContacts.flatMap((item) => item.tags ?? []))), [rawContacts]);
  const segments = useMemo(
    () => Array.from(new Set(rawContacts.map((item) => item.rfm?.segment).filter(Boolean))) as string[],
    [rawContacts],
  );
  const clusterClienti = useMemo(
    () => Array.from(new Set(rawContacts.map((item) => item.clusters?.clienti).filter(Boolean))) as string[],
    [rawContacts],
  );
  const clusterProdotti = useMemo(
    () => Array.from(new Set(rawContacts.map((item) => item.clusters?.prodotti).filter(Boolean))) as string[],
    [rawContacts],
  );
  const ownerOptions = useMemo(
    () => Array.from(new Set(rawContacts.map((item) => item.ownerId))).map((value) => ({ value, label: value })),
    [rawContacts],
  );

  const columns = useMemo<ColumnsType<Contact>>(
    () => [
      {
        title: 'Nome',
        key: 'name',
        render: (_, contact) => (
          <Space direction="vertical" size={0}>
            <Typography.Link onClick={() => navigate(`/customers/${contact.id}`)}>
              {contact.firstName} {contact.lastName}
            </Typography.Link>
            <Typography.Text type="secondary">{contact.email ?? '—'}</Typography.Text>
          </Space>
        ),
      },
      {
        title: 'Territorio',
        dataIndex: 'territory',
        key: 'territory',
        render: (value: Territory) => <Tag color="purple">{value}</Tag>,
      },
      {
        title: 'Tag',
        key: 'tags',
        render: (_, contact) => (
          <Space wrap>
            {(contact.tags ?? []).map((tag) => (
              <Tag key={tag}>{tag}</Tag>
            ))}
            {contact.tags?.length ? null : <Tag color="default">Nessun tag</Tag>}
          </Space>
        ),
      },
      {
        title: 'Stato',
        key: 'status',
        render: (_, contact) =>
          contact.isActive ? <Tag color="green">Attivo</Tag> : <Tag color="blue">Prospect</Tag>,
      },
      {
        title: 'Ultimo ordine',
        dataIndex: 'lastOrderDate',
        key: 'lastOrderDate',
        render: (value: string | undefined) => (
          <span className="inline-block max-w-[160px] whitespace-nowrap truncate tabular-nums">
            {formatDateIt(value)}
          </span>
        ),
      },
      {
        title: 'Azioni',
        key: 'actions',
        render: (_, contact) => {
          // ANCHOR: UI_HIDE_ADD_IF_MEMBER_BEGIN
          const membershipBase = contact.pipelineStates?.find((state) => state.isActive) ?? null;
          const membership = membershipBase ? { ...membershipBase, exists: true as const } : membershipBase;
          const showAddToPipeline = !(membership?.exists === true);
          const currentPipeline = membership?.pipeline
            ? membership.pipeline === 'PULL'
              ? 'Pipeline PULL'
              : 'Pipeline PUSH'
            : null;
          const currentStageCode =
            membership?.pipeline && membership?.stage
              ? normalizeStageToFE(membership.pipeline, membership.stage)
              : null;
          const stageLabel = currentStageCode ? stageCodeToLabel(currentStageCode) : null;
          const membershipTag = !showAddToPipeline && membership ? (
            <Tag color={membership.pipeline === 'PULL' ? 'green' : 'geekblue'}>
              {currentPipeline} • {stageLabel ?? currentStageCode ?? membership.stage}
            </Tag>
          ) : null;
          // ANCHOR: UI_HIDE_ADD_IF_MEMBER_END
          return (
            <Space>
              {membershipTag ?? (
                <Button type="link" onClick={() => openPipelineDialog(contact)}>
                  Aggiungi a Pipeline (PUSH/PULL)
                </Button>
              )}
              <Button type="link" onClick={() => openTimelineModal(contact)}>
                Vedi Timeline
              </Button>
            </Space>
          );
        },
      },
    ],
    [navigate, openPipelineDialog, openTimelineModal],
  );

  const handleFiltersChange = (_: unknown, allValues: ContactFilters) => {
    setFilters((previous) => ({
      ...previous,
      ...allValues,
    }));
  };

  const resetFilters = () => {
    const base: ContactFilters = {
      tags: [],
      q: undefined,
      region: undefined,
      province: undefined,
      segment: undefined,
      clusterClienti: undefined,
      clusterProdotti: undefined,
      ownerId: undefined,
    };
    filtersForm.resetFields();
    setFilters((previous) => ({
      ...previous,
      ...base,
    }));
  };

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <Space align="center" style={{ justifyContent: 'space-between', width: '100%' }}>
        <div>
          <Typography.Title level={3} style={{ marginBottom: 0 }}>
            Rubrica Clienti
          </Typography.Title>
          <Typography.Text type="secondary">
            {activeTerritory === 'ALL'
              ? 'Visualizzazione di tutti i territori disponibili'
              : `Filtro territorio: ${activeTerritory}`}
          </Typography.Text>
        </div>
        <Space>
          <Segmented
            value={viewMode}
            options={[
              { value: 'cards', label: 'Vista card' },
              { value: 'list', label: 'Vista lista' },
            ]}
            onChange={(value) => setViewMode(value as 'cards' | 'list')}
          />
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setModalOpen(true)}>
            Nuovo contatto
          </Button>
        </Space>
      </Space>

      <Card>
        <Form<ContactFilters>
          form={filtersForm}
          layout="vertical"
          onValuesChange={handleFiltersChange}
          initialValues={filters}
        >
          <Row gutter={[16, 16]}>
            <Col xs={24} md={12} lg={8}>
              <Form.Item name="q" label="Ricerca testo">
                <Input.Search allowClear placeholder="Nome, email o azienda" />
              </Form.Item>
            </Col>
            <Col xs={24} md={12} lg={8}>
              <Form.Item name="region" label="Regione">
                <Select
                  allowClear
                  placeholder="Tutte le regioni"
                  options={regions.map((value) => ({ value, label: value }))}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12} lg={8}>
              <Form.Item name="province" label="Provincia">
                <Select
                  allowClear
                  placeholder="Tutte le province"
                  options={provinces.map((value) => ({ value, label: value }))}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12} lg={8}>
              <Form.Item name="tags" label="Tag">
                <Select
                  mode="multiple"
                  allowClear
                  placeholder="Seleziona tag"
                  options={tagOptions.map((value) => ({ value, label: value }))}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12} lg={8}>
              <Form.Item name="segment" label="Segmento RFM">
                <Select
                  allowClear
                  placeholder="Tutti i segmenti"
                  options={segments.map((value) => ({ value, label: value }))}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12} lg={8}>
              <Form.Item name="clusterClienti" label="Cluster Clienti">
                <Select
                  allowClear
                  placeholder="Tutti i cluster clienti"
                  options={clusterClienti.map((value) => ({ value, label: value }))}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12} lg={8}>
              <Form.Item name="clusterProdotti" label="Cluster Prodotti">
                <Select
                  allowClear
                  placeholder="Tutti i cluster prodotti"
                  options={clusterProdotti.map((value) => ({ value, label: value }))}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12} lg={8}>
              <Form.Item name="ownerId" label="Owner">
                <Select allowClear placeholder="Tutti" options={ownerOptions} />
              </Form.Item>
            </Col>
          </Row>
          <Space>
            <Button type="default" icon={<ReloadOutlined />} onClick={resetFilters}>
              Reset filtri
            </Button>
          </Space>
        </Form>
      </Card>

      {viewMode === 'cards' ? (
        <Row gutter={[16, 16]}>
          {filteredContacts.map((contact) => {
            return (
              <Col key={contact.id} xs={24} md={12} xl={8}>
                <ClientCard
                  contact={contact}
                  onClick={(selected) => navigate(`/customers/${selected.id}`)}
                  onOpenTimeline={openTimelineModal}
                  onOpenPipeline={openPipelineDialog}
                />
              </Col>
            );
          })}
        </Row>
      ) : (
        <Table<Contact>
          rowKey="id"
          loading={isLoading}
          columns={columns}
          dataSource={filteredContacts}
          pagination={false}
          locale={{ emptyText: 'Nessun contatto disponibile' }}
        />
      )}

      <Modal
        title={
          pipelineModal.contact
            ? `Aggiungi ${pipelineModal.contact.firstName} ${pipelineModal.contact.lastName} alla pipeline`
            : 'Aggiungi a Pipeline'
        }
        open={pipelineModal.open}
        onCancel={closePipelineDialog}
        onOk={handlePipelineSubmit}
        confirmLoading={addToPipeline.isPending}
        destroyOnClose
      >
        <Form<{ pipeline: PipelineType; stage: string; note?: string }>
          form={pipelineForm}
          layout="vertical"
          onValuesChange={(changed) => {
            if (changed.pipeline) {
              const nextPipeline = changed.pipeline as PipelineType;
              pipelineForm.setFieldsValue({ stage: defaultStageByPipeline[nextPipeline] });
            }
          }}
        >
          <Form.Item
            name="pipeline"
            label="Pipeline"
            rules={[{ required: true, message: 'Seleziona una pipeline' }]}
          >
            <Select
              options={[
                { value: 'PUSH', label: 'Prospect PUSH' },
                { value: 'PULL', label: 'Clienti attivi PULL' },
              ]}
            />
          </Form.Item>
          <Form.Item shouldUpdate={(prev, next) => prev.pipeline !== next.pipeline} noStyle>
            {({ getFieldValue }) => {
              const currentPipeline = getFieldValue('pipeline') as PipelineType | undefined;
              if (!currentPipeline) {
                return null;
              }
              const options = stageOptionsByPipeline[currentPipeline];
              return (
                <Form.Item
                  name="stage"
                  label="Stage"
                  rules={[{ required: true, message: 'Seleziona uno stage' }]}
                >
                  <Select<unknown, SimpleOption> options={options} />
                </Form.Item>
              );
            }}
          </Form.Item>
          <Form.Item name="note" label="Nota (opzionale)">
            <Input.TextArea autoSize={{ minRows: 3, maxRows: 6 }} maxLength={240} showCount allowClear />
          </Form.Item>
        </Form>
      </Modal>

      <LeadQuickModal open={!!quickView} target={quickView} onClose={closeTimelineModal} />

      <Modal
        title="Nuovo contatto"
        open={modalOpen}
        onCancel={() => {
          setModalOpen(false);
          form.resetFields();
        }}
        onOk={() => form.submit()}
        confirmLoading={createContact.isPending}
        destroyOnClose
      >
        <Form<CreateContactForm>
          form={form}
          layout="vertical"
          onFinish={handleCreate}
          initialValues={{ territory: territoryOptions[0]?.value }}
        >
          <Form.Item
            name="firstName"
            label="Nome"
            rules={[{ required: true, message: 'Inserisci il nome' }]}
          >
            <Input />
          </Form.Item>
          <Form.Item
            name="lastName"
            label="Cognome"
            rules={[{ required: true, message: 'Inserisci il cognome' }]}
          >
            <Input />
          </Form.Item>
          <Form.Item name="companyName" label="Ragione sociale">
            <Input />
          </Form.Item>
          <Form.Item name="email" label="Email" rules={[{ type: 'email', message: 'Email non valida' }]}>
            <Input />
          </Form.Item>
          <Form.Item name="phone" label="Telefono">
            <Input />
          </Form.Item>
          <Form.Item
            name="territory"
            label="Territorio"
            rules={[{ required: true, message: 'Seleziona un territorio' }]}
          >
            <Select options={territoryOptions} placeholder="Seleziona territorio" />
          </Form.Item>
          <Form.Item name="region" label="Regione">
            <Input />
          </Form.Item>
          <Form.Item name="tags" label="Tag" tooltip="Premi Invio per aggiungere un nuovo tag">
            <Select mode="tags" placeholder="Aggiungi tag" />
          </Form.Item>
        </Form>
      </Modal>
    </Space>
  );
};

export default ContactsPage;
