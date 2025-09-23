import { DashboardOutlined, ProjectOutlined, TeamOutlined, BarChartOutlined } from '@ant-design/icons';
import { Layout, Menu, Space, Typography } from 'antd';
import type { MenuProps } from 'antd';
import { PropsWithChildren } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';

const { Header, Sider, Content } = Layout;

const menuItems: MenuProps['items'] = [
  {
    key: '/dashboard',
    icon: <DashboardOutlined />,
    label: <Link to="/dashboard">Dashboard</Link>,
  },
  {
    key: '/sales-pipeline',
    icon: <ProjectOutlined />,
    label: <Link to="/sales-pipeline">Pipeline</Link>,
  },
  {
    key: '/accounts',
    icon: <TeamOutlined />,
    label: <Link to="/accounts">Clienti</Link>,
  },
  {
    key: '/analytics',
    icon: <BarChartOutlined />,
    label: <Link to="/analytics">Analytics</Link>,
  },
];

export const AppLayout = ({ children }: PropsWithChildren) => {
  const location = useLocation();
  const selectedKey = menuItems?.find((item) =>
    typeof item?.key === 'string' && location.pathname.startsWith(item.key)
  )?.key;

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider breakpoint="lg" collapsedWidth="0">
        <div
          style={{
            height: 64,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'white',
            fontWeight: 600,
            fontSize: 18,
            letterSpacing: 0.5,
          }}
        >
          Nexus CRM
        </div>
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={selectedKey ? [selectedKey] : []}
          items={menuItems}
        />
      </Sider>
      <Layout>
        <Header
          style={{
            background: 'white',
            padding: '0 24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            boxShadow: '0 1px 4px rgba(0,0,0,0.08)',
            zIndex: 10,
          }}
        >
          <Typography.Title level={4} style={{ margin: 0 }}>
            NEXUS-CRM TSvapo
          </Typography.Title>
          <Space size="large">
            <Typography.Text strong>Modalità Insight</Typography.Text>
          </Space>
        </Header>
        <Content style={{ margin: '24px 24px 48px', minHeight: 'calc(100vh - 112px)' }}>
          {children ?? <Outlet />}
        </Content>
      </Layout>
    </Layout>
  );
};
