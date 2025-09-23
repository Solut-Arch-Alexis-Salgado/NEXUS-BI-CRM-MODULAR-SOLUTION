import { CalendarOutlined, EuroCircleOutlined, MailOutlined, PhoneOutlined } from '@ant-design/icons';
import { Card, Col, List, Row, Space, Tag, Typography } from 'antd';
import { useAccountSnapshots } from '../hooks';

const localeDate = (value?: string) =>
  value ? new Date(value).toLocaleDateString('it-IT') : '—';

export const AccountsPage = () => {
  const { data, isLoading } = useAccountSnapshots();

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <Typography.Title level={3}>Clienti e Relazioni</Typography.Title>
      <Row gutter={[16, 16]}>
        {data?.map((snapshot) => (
          <Col xs={24} md={12} key={snapshot.contact.id}>
            <Card loading={isLoading} title={snapshot.contact.companyName ?? `${snapshot.contact.firstName} ${snapshot.contact.lastName}`}>
              <Space direction="vertical" size="middle" style={{ width: '100%' }}>
                <Space size="large" wrap>
                  <Space>
                    <MailOutlined />
                    <Typography.Text>{snapshot.contact.email}</Typography.Text>
                  </Space>
                  <Space>
                    <PhoneOutlined />
                    <Typography.Text>{snapshot.contact.phone ?? 'N/D'}</Typography.Text>
                  </Space>
                  <Space>
                    <EuroCircleOutlined />
                    <Typography.Text>
                      LTV €{(snapshot.contact.lifetimeValue ?? 0).toLocaleString('it-IT')}
                    </Typography.Text>
                  </Space>
                </Space>

                <Space direction="vertical" size="small">
                  <Typography.Text type="secondary">Lead aperti</Typography.Text>
                  <Space wrap>
                    {snapshot.openLeads.length === 0 ? (
                      <Tag color="green">Nessuno</Tag>
                    ) : (
                      snapshot.openLeads.map((lead) => (
                        <Tag key={lead.id} color="geekblue">
                          {lead.title}
                        </Tag>
                      ))
                    )}
                  </Space>
                </Space>

                <Space direction="vertical" size="small">
                  <Typography.Text type="secondary">Ultimo ordine</Typography.Text>
                  <Typography.Text>
                    {snapshot.lastOrder ? (
                      <>
                        <CalendarOutlined />{' '}
                        {localeDate(snapshot.lastOrder.orderDate)} – €
                        {snapshot.lastOrder.totalValue.toLocaleString('it-IT')}
                      </>
                    ) : (
                      'Nessun ordine registrato'
                    )}
                  </Typography.Text>
                </Space>

                <div>
                  <Typography.Text type="secondary">Ultime interazioni</Typography.Text>
                  <List
                    size="small"
                    dataSource={snapshot.recentInteractions}
                    locale={{ emptyText: 'Nessuna interazione registrata' }}
                    renderItem={(interaction) => (
                      <List.Item>
                        <Space direction="vertical" size={2} style={{ width: '100%' }}>
                          <Typography.Text strong>{interaction.type}</Typography.Text>
                          <Typography.Text type="secondary">
                            {localeDate(interaction.date)} – {interaction.summary ?? 'N/D'}
                          </Typography.Text>
                        </Space>
                      </List.Item>
                    )}
                  />
                </div>
              </Space>
            </Card>
          </Col>
        ))}
      </Row>
    </Space>
  );
};
