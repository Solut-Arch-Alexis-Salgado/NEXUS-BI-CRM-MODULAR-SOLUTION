import {
  DashboardOutlined,
  ProjectOutlined,
  TeamOutlined,
  ThunderboltOutlined,
  LogoutOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { Avatar, Button, Layout, Menu, Select, Space, Typography } from 'antd';
import type { MenuProps } from 'antd';
import { useMemo } from 'react';
import type { PropsWithChildren } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const { Header, Sider, Content } = Layout;

const formatRole = (role?: string) =>
  role
    ? role
        .split('_')
        .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
        .join(' ')
    : 'Ruolo non assegnato';

export const AppLayout = ({ children }: PropsWithChildren) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout, activeTerritory, setActiveTerritory, allowedTerritories } = useAuth();

  const menuItems = useMemo<MenuProps['items']>(() => {
    const items: MenuProps['items'] = [
      { key: '/dashboard', icon: <DashboardOutlined />, label: <Link to="/dashboard">Dashboard</Link> },
      { key: '/deals', icon: <ProjectOutlined />, label: <Link to="/deals">Pipeline</Link> },
      { key: '/contacts', icon: <TeamOutlined />, label: <Link to="/contacts">Contatti</Link> },
      { key: '/quick-order', icon: <ThunderboltOutlined />, label: <Link to="/quick-order">Ordine rapido</Link> },
    ];
    if (user?.role === 'CEO' || user?.role === 'BACKOFFICE') {
      items.splice(2, 0, {
        key: '/reports',
        icon: <ProjectOutlined />,
        label: <Link to="/reports">Report</Link>,
      });
    }
    return items;
  }, [user?.role]);

  const selectedKey = useMemo(() => {
    if (location.pathname.startsWith('/customers')) {
      return '/contacts';
    }
    const entry = menuItems?.find((item) =>
      typeof item?.key === 'string' && location.pathname.startsWith(item.key)
    );
    return typeof entry?.key === 'string' ? entry.key : undefined;
  }, [location.pathname, menuItems]);

  const territoryOptions = useMemo(() => {
    const unique = Array.from(new Set(allowedTerritories));
    const baseOptions = unique.map((territory) => ({ value: territory, label: territory }));
    if (user?.role === 'BACKOFFICE') {
      return [{ value: 'ALL', label: 'Tutti i territori' }, ...baseOptions];
    }
    return baseOptions;
  }, [allowedTerritories, user?.role]);

  const initials = user ? `${user.firstName?.[0] ?? ''}${user.lastName?.[0] ?? ''}`.toUpperCase() : '';

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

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
          <Space size="large" align="center">
            <Space size={8} align="center">
              <Typography.Text type="secondary">Territorio</Typography.Text>
              <Select
                value={activeTerritory}
                options={territoryOptions}
                onChange={(value) =>
                  setActiveTerritory(value as 'ALL' | (typeof allowedTerritories)[number])
                }
                style={{ minWidth: 160 }}
              />
            </Space>
            <Space align="center" size="small">
              <Avatar icon={<UserOutlined />} style={{ backgroundColor: '#7c3aed' }}>
                {initials || undefined}
              </Avatar>
              <Space direction="vertical" size={0} style={{ lineHeight: 1 }}>
                <Typography.Text strong>
                  {user ? `${user.firstName} ${user.lastName}` : 'Utente'}
                </Typography.Text>
                <Typography.Text type="secondary">{formatRole(user?.role)}</Typography.Text>
              </Space>
              <Button type="link" icon={<LogoutOutlined />} onClick={handleLogout}>
                Esci
              </Button>
            </Space>
          </Space>
        </Header>
        <Content style={{ margin: '24px 24px 48px', minHeight: 'calc(100vh - 112px)' }}>
          {children ?? <Outlet />}
        </Content>
      </Layout>
    </Layout>
  );
};
