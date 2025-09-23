import { MailOutlined, PhoneOutlined, PlusOutlined } from '@ant-design/icons';
import { App, Button, Card, Form, Input, List, Modal, Select, Space, Tag, Typography } from 'antd';
import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { useContacts } from '../hooks';
import type { Contact, Territory } from '../types';
import { Api } from '../lib';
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

export const ContactsPage = () => {
  const { contacts, isLoading } = useContacts();
  const { user, hasTerritoryAccess, activeTerritory, allowedTerritories } = useAuth();
  const [modalOpen, setModalOpen] = useState(false);
  const [form] = Form.useForm<CreateContactForm>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { message } = App.useApp();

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
