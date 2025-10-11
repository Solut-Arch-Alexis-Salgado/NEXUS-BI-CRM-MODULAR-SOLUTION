import { CalendarOutlined, MailOutlined, PhoneOutlined, ShopOutlined } from '@ant-design/icons';
import { App, Button, Card, Col, Descriptions, List, Result, Row, Space, Statistic, Tag, Typography } from 'antd';
import { useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { useNavigate, useParams } from 'react-router-dom';
import { useAccountSnapshots, useLeads, useOrders } from '../hooks';
import type { AccountSnapshot, Contact, Interaction, Lead, Order } from '../types';
import { useAuth } from '../context/AuthContext';
import { evaluateContactDataQuality, getDataQualityBadgeColor } from '../lib/dataQuality';
import { Api } from '../lib';

const CustomerDetailPage = () => {
  const { contactId } = useParams<{ contactId: string }>();
  const snapshots = useAccountSnapshots();
  const leadsQuery = useLeads();
  const ordersQuery = useOrders();
  const { user, hasTerritoryAccess } = useAuth();
  const navigate = useNavigate();
  const { message } = App.useApp();

  const contactQuery = useQuery<Contact>({
    queryKey: ['contact', contactId],
    queryFn: () => Api.getContact(contactId!),
    enabled: Boolean(contactId),
    retry: false,
  });

  useEffect(() => {
    if (!contactQuery.error) {
      return;
    }
    if (isAxiosError(contactQuery.error) && contactQuery.error.response?.status === 404) {
      message.error('Cliente non trovato');
      navigate('/contacts', { replace: true });
    }
  }, [contactQuery.error, message, navigate]);

  const snapshot = useMemo(
    () => snapshots.data?.find((item: AccountSnapshot) => item.contact.id === contactId),
    [snapshots.data, contactId],
  );

  const relatedLeads = useMemo(
    () => (leadsQuery.data ?? []).filter((lead: Lead) => lead.contactId === contactId),
    [leadsQuery.data, contactId]
  );

  const relatedOrders = useMemo(
    () => (ordersQuery.data ?? []).filter((order: Order) => order.contactId === contactId),
    [ordersQuery.data, contactId]
  );

  if (snapshots.isLoading || contactQuery.isLoading) {
    return <Card loading style={{ minHeight: 320 }} />;
  }

  const resolvedContact = snapshot?.contact ?? contactQuery.data ?? null;

  if (!resolvedContact) {
    return <Result status="404" title="Cliente non trovato" subTitle="Il contatto richiesto non è disponibile" />;
  }

  const authorized =
    hasTerritoryAccess(resolvedContact.territory) &&
    (user?.role !== 'SALES_REP' || resolvedContact.ownerId === user?.id);

  if (!authorized) {
    return <Result status="403" title="Accesso negato" subTitle="Non disponi dei permessi per questo cliente" />;
  }

  const dataQuality = evaluateContactDataQuality(resolvedContact);
  const lastOrder = snapshot?.lastOrder ?? relatedOrders[0];

  const handleQuickOrder = () => {
    navigate('/quick-order', { state: { contactId } });
  };

  const handleCopyEmail = () => {
    if (!resolvedContact.email) {
      message.warning('Email non disponibile');
      return;
    }
    navigator.clipboard.writeText(resolvedContact.email);
    message.success('Email copiata negli appunti');
  };

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <Space align="center" style={{ justifyContent: 'space-between', width: '100%' }}>
        <div>
          <Typography.Title level={3} style={{ marginBottom: 0 }}>
            {resolvedContact.companyName ?? `${resolvedContact.firstName} ${resolvedContact.lastName}`}
          </Typography.Title>
          <Typography.Text type="secondary">Territorio {resolvedContact.territory}</Typography.Text>
        </div>
        <Space>
          <Button onClick={() => navigate('/contacts')}>Torna alla lista</Button>
          <Button type="primary" onClick={handleQuickOrder} icon={<ShopOutlined />}>Ordine rapido</Button>
        </Space>
      </Space>

      <Card>
        <Row gutter={[24, 24]}>
          <Col xs={24} md={14}>
            <Space direction="vertical" size="middle" style={{ width: '100%' }}>
              <Space size="large" wrap>
                <Space>
                  <MailOutlined />
                  <Typography.Link onClick={handleCopyEmail}>{resolvedContact.email ?? '—'}</Typography.Link>
                </Space>
                <Space>
                  <PhoneOutlined />
                  <Typography.Text>{resolvedContact.phone ?? '—'}</Typography.Text>
                </Space>
                <Tag color="purple">{resolvedContact.region ?? 'Regione N/D'}</Tag>
              </Space>

              <Space wrap>
                {dataQuality.length === 0 ? <Tag color="green">Dati completi</Tag> : null}
                {dataQuality.map((badge) => (
                  <Tag key={badge.key} color={getDataQualityBadgeColor(badge.severity)}>
                    {badge.label}
                  </Tag>
                ))}
              </Space>

              <Descriptions bordered size="small" column={1} labelStyle={{ width: 200 }}>
                <Descriptions.Item label="Responsabile">{resolvedContact.ownerId}</Descriptions.Item>
                <Descriptions.Item label="Ultimo ordine">
                  {lastOrder
                    ? `${new Date(lastOrder.orderDate).toLocaleDateString('it-IT')} · €${lastOrder.totalValue.toLocaleString('it-IT', { maximumFractionDigits: 0 })}`
                    : 'Nessun ordine registrato'}
                </Descriptions.Item>
                <Descriptions.Item label="Tag">
                  <Space wrap>
                    {(resolvedContact.tags ?? []).map((tag: string) => (
                      <Tag key={tag}>{tag}</Tag>
                    ))}
                    {resolvedContact.tags?.length ? null : <Tag color="default">Nessun tag</Tag>}
                  </Space>
                </Descriptions.Item>
              </Descriptions>
            </Space>
          </Col>
          <Col xs={24} md={10}>
            <Card size="small" title="Valore cliente">
              <Space direction="vertical" size="middle" style={{ width: '100%' }}>
                <Statistic
                  title="Lifetime value"
                  prefix="€"
                  value={resolvedContact.lifetimeValue ?? 0}
                  precision={0}
                />
                <Statistic
                  title="Lead aperti"
                  value={snapshot?.openLeads.length ?? relatedLeads.length}
                  suffix="lead"
                />
              </Space>
            </Card>
          </Col>
        </Row>
      </Card>

      <Row gutter={[24, 24]}>
        <Col xs={24} md={12}>
          <Card title="Lead collegati" loading={leadsQuery.isLoading}>
            <List
              dataSource={relatedLeads}
              locale={{ emptyText: 'Nessun lead associato' }}
              renderItem={(lead: Lead) => (
                <List.Item>
                  <Space direction="vertical" size={2} style={{ width: '100%' }}>
                    <Typography.Text strong>{lead.title}</Typography.Text>
                    <Typography.Text type="secondary">
                      Stato: {lead.status} · €{(lead.value ?? 0).toLocaleString('it-IT', { maximumFractionDigits: 0 })}
                    </Typography.Text>
                    {lead.expectedCloseDate ? (
                      <Typography.Text type="secondary">
                        <CalendarOutlined /> {new Date(lead.expectedCloseDate).toLocaleDateString('it-IT')}
                      </Typography.Text>
                    ) : null}
                  </Space>
                </List.Item>
              )}
            />
          </Card>
        </Col>
        <Col xs={24} md={12}>
          <Card title="Ordini recenti" loading={ordersQuery.isLoading}>
            <List
              dataSource={relatedOrders}
              locale={{ emptyText: 'Nessun ordine registrato' }}
              renderItem={(order: Order) => (
                <List.Item>
                  <Space direction="vertical" size={2} style={{ width: '100%' }}>
                    <Typography.Text strong>
                      {new Date(order.orderDate).toLocaleDateString('it-IT')} · €
                      {order.totalValue.toLocaleString('it-IT', { maximumFractionDigits: 0 })}
                    </Typography.Text>
                    <Typography.Text type="secondary">Stato: {order.status}</Typography.Text>
                  </Space>
                </List.Item>
              )}
            />
          </Card>
        </Col>
      </Row>

      <Card title="Interazioni recenti">
        <List
          dataSource={snapshot?.recentInteractions ?? []}
          locale={{ emptyText: 'Nessuna interazione registrata' }}
          renderItem={(interaction: Interaction) => (
            <List.Item>
              <Space direction="vertical" size={2} style={{ width: '100%' }}>
                <Typography.Text strong>{interaction.type}</Typography.Text>
                <Typography.Text type="secondary">
                  {new Date(interaction.date).toLocaleString('it-IT')} · {interaction.summary ?? 'N/D'}
                </Typography.Text>
              </Space>
            </List.Item>
          )}
        />
      </Card>
    </Space>
  );
};

export default CustomerDetailPage;
