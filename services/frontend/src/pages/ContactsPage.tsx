import { MailOutlined, PhoneOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import { App, Button, Card, Col, Form, Input, List, Modal, Row, Select, Space, Tag, Typography } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { useContacts } from '../hooks';
import type { Contact, Territory } from '../types';
import { Api } from '../lib';
import type { ContactFilters } from '../lib';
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
  const [form] = Form.useForm<CreateContactForm>();
  const [filtersForm] = Form.useForm<ContactFilters>();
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
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setModalOpen(true)}>
          Nuovo contatto
        </Button>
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

      <List
        loading={isLoading}
        dataSource={filteredContacts}
        grid={{ gutter: 16, xs: 1, md: 2, xl: 3 }}
        locale={{ emptyText: 'Nessun contatto disponibile' }}
        renderItem={(contact: Contact) => {
          const qualityBadges = evaluateContactDataQuality(contact);
          return (
            <List.Item>
              <Card
                title={`${contact.firstName} ${contact.lastName}`}
                hoverable
                onClick={() => navigate(`/customers/${contact.id}`)}
              >
                <Space direction="vertical" size="middle" style={{ width: '100%' }}>
                  <Space size="large" wrap>
                    <Space>
                      <MailOutlined />
                      <Typography.Text>{contact.email ?? '—'}</Typography.Text>
                    </Space>
                    <Space>
                      <PhoneOutlined />
                      <Typography.Text>{contact.phone ?? '—'}</Typography.Text>
                    </Space>
                    <Tag color="purple">{contact.territory}</Tag>
                  </Space>

                  <Space direction="vertical" size={4}>
                    <Typography.Text type="secondary">Tag cliente</Typography.Text>
                    <Space wrap>
                      {(contact.tags ?? []).map((tag: string) => (
                        <Tag key={tag}>{tag}</Tag>
                      ))}
                      {contact.tags?.length ? null : <Tag color="default">Nessun tag</Tag>}
                    </Space>
                  </Space>

                  {contact.rfm ? (
                    <Space direction="vertical" size={4}>
                      <Typography.Text type="secondary">Segmento RFM</Typography.Text>
                      <Tag color="blue">{contact.rfm.segment}</Tag>
                    </Space>
                  ) : null}

                  <Space direction="vertical" size={4}>
                    <Typography.Text type="secondary">Qualità dati</Typography.Text>
                    <Space wrap>
                      {qualityBadges.map((badge) => (
                        <Tag key={badge.key} color={getDataQualityBadgeColor(badge.severity)}>
                          {badge.label}
                        </Tag>
                      ))}
                      {qualityBadges.length === 0 ? <Tag color="green">Completo</Tag> : null}
                    </Space>
                  </Space>

                  <Typography.Text type="secondary">
                    Ultimo ordine: {contact.lastOrderDate ? new Date(contact.lastOrderDate).toLocaleDateString('it-IT') : '—'}
                  </Typography.Text>
                </Space>
              </Card>
            </List.Item>
          );
        }}
      />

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
