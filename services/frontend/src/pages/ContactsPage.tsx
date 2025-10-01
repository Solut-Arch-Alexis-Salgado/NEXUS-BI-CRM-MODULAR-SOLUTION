import { PhoneOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons';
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
import type { ColumnsType } from 'antd/es/table';
import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { useContacts } from '../hooks';
import type { Contact, Lead, PipelineType, PullPipelineItem, Territory } from '../types';
import { Api } from '../lib';
import { formatCurrencyIt, formatDateIt } from '../lib/format';
import { LeadQuickModal, type QuickViewTarget } from '../components';
import type { ContactFilters, PaginatedContacts } from '../lib';
import { evaluateContactDataQuality, getDataQualityBadgeColor } from '../lib/dataQuality';
import { useAuth } from '../context/AuthContext';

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
  const [pipelineForm] = Form.useForm<{ pipeline: PipelineType }>();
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

  const createPipelineEntry = useMutation({
    mutationFn: async ({ contact, pipeline }: { contact: Contact; pipeline: PipelineType }) => {
      if (!user) {
        throw new Error('Utente non autenticato');
      }
      return await Api.createPipelineEntry({
        pipeline,
        contactId: contact.id,
        ownerId: user.id,
        territory: contact.territory,
        amount: contact.lifetimeValue ?? 0,
        expectedValue: contact.lifetimeValue ?? 0,
        title: `${contact.company ?? `${contact.firstName} ${contact.lastName}`}`.trim(),
      });
    },
    onSuccess: (result, variables) => {
      const lead = result.lead;
      if (lead) {
        queryClient.setQueryData<Lead[] | undefined>(['leads'], (current) =>
          current ? [lead, ...current] : [lead],
        );
        queryClient.invalidateQueries({ queryKey: ['pipeline', 'summary', 'PUSH'] });
        queryClient.invalidateQueries({ queryKey: ['pipeline', 'metrics', 'PUSH'] });
      }
      const pullItem = result.item;
      if (pullItem) {
        queryClient.setQueryData<PullPipelineItem[] | undefined>(['pipeline', 'items', 'PULL'], (current) =>
          current ? [pullItem, ...current] : [pullItem],
        );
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
              ? { ...item, isActive: result.pipeline === 'PULL' ? true : item.isActive }
              : item,
          ),
        };
      });
    },
    onError: () => {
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

  const openPipelineDialog = (contact: Contact) => {
    setPipelineModal({ open: true, contact });
    pipelineForm.setFieldsValue({ pipeline: contact.isActive ? 'PULL' : 'PUSH' });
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
    await createPipelineEntry.mutateAsync({ contact: pipelineModal.contact, pipeline: values.pipeline });
    message.success(
      values.pipeline === 'PULL'
        ? 'Contatto promosso nella pipeline clienti attivi'
        : 'Lead creato nella pipeline prospect',
    );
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
        render: (_, contact) => (
          <Space>
            <Button type="link" onClick={() => openPipelineDialog(contact)}>
              Aggiungi a Pipeline (PUSH/PULL)
            </Button>
            <Button type="link" onClick={() => openTimelineModal(contact)}>
              Vedi Timeline
            </Button>
          </Space>
        ),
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
            const qualityBadges = evaluateContactDataQuality(contact);
            return (
              <Col key={contact.id} xs={24} md={12} xl={8}>
                <Card
                  hoverable
                  onClick={() => navigate(`/customers/${contact.id}`)}
                  style={{ minHeight: 180 }}
                >
                  <Space direction="vertical" size={12} style={{ width: '100%' }}>
                    <Space align="center" style={{ justifyContent: 'space-between', width: '100%' }}>
                      <div>
                        <Typography.Text strong>
                          {contact.firstName} {contact.lastName}
                        </Typography.Text>
                        <div>
                          <Typography.Text type="secondary">{contact.email ?? '—'}</Typography.Text>
                        </div>
                      </div>
                      <Space>
                        {contact.isActive ? <Tag color="green">Cliente attivo</Tag> : <Tag color="blue">Prospect</Tag>}
                        <Tag color="purple">{contact.territory}</Tag>
                      </Space>
                    </Space>
                    <Space size="small">
                      <PhoneOutlined />
                      <Typography.Text>{contact.phone ?? '—'}</Typography.Text>
                    </Space>
                    <Space direction="vertical" size={4}>
                      <Typography.Text type="secondary">Tag cliente</Typography.Text>
                      <Space wrap>
                        {(contact.tags ?? []).map((tag) => (
                          <Tag key={tag}>{tag}</Tag>
                        ))}
                        {contact.tags?.length ? null : <Tag color="default">Nessun tag</Tag>}
                      </Space>
                    </Space>
                    <Space wrap>
                      {qualityBadges.slice(0, 2).map((badge) => (
                        <Tag key={badge.key} color={getDataQualityBadgeColor(badge.severity)}>
                          {badge.label}
                        </Tag>
                      ))}
                    </Space>
                    <Space style={{ justifyContent: 'space-between', width: '100%' }} align="start">
                      <Space direction="vertical" size={2}>
                        <Typography.Text type="secondary">
                          Ultimo ordine:{' '}
                          <span className="inline-block max-w-[160px] whitespace-nowrap truncate tabular-nums">
                            {formatDateIt(contact.lastOrderDate)}
                          </span>
                        </Typography.Text>
                        <Typography.Text type="secondary">
                          Valore ultimo ordine:{' '}
                          <span className="inline-block max-w-[160px] whitespace-nowrap truncate tabular-nums">
                            {formatCurrencyIt(contact.lastOrderValue)}
                          </span>
                        </Typography.Text>
                      </Space>
                      <Space>
                        <Button
                          type="default"
                          size="small"
                          onClick={(event) => {
                            event.stopPropagation();
                            openTimelineModal(contact);
                          }}
                        >
                          Vedi Timeline
                        </Button>
                        <Button
                          type="primary"
                          size="small"
                          onClick={(event) => {
                            event.stopPropagation();
                            openPipelineDialog(contact);
                          }}
                        >
                          Aggiungi a Pipeline (PUSH/PULL)
                        </Button>
                      </Space>
                    </Space>
                  </Space>
                </Card>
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
        confirmLoading={createPipelineEntry.isPending}
        destroyOnClose
      >
        <Form<{ pipeline: PipelineType }> form={pipelineForm} layout="vertical">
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
