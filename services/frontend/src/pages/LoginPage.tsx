import { LoginOutlined } from '@ant-design/icons';
import { App, Button, Card, Form, Select, Space, Typography } from 'antd';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

interface LoginFormValues {
  userId: string;
}

interface LocationState {
  from?: string;
}

const roleLabel = (role: string) =>
  role
    .split('_')
    .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
    .join(' ');

export const LoginPage = () => {
  const { availableUsers, login, isAuthenticated } = useAuth();
  const location = useLocation();
  const { message } = App.useApp();
  const state = (location.state as LocationState | undefined) ?? {};
  const redirectPath = state.from ?? '/dashboard';

  const handleFinish = (values: LoginFormValues) => {
    try {
      login(values.userId);
      message.success('Accesso effettuato');
    } catch (error) {
      console.error(error);
      message.error('Credenziali non valide');
    }
  };

  if (isAuthenticated) {
    return <Navigate to={redirectPath} replace />;
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        background: 'radial-gradient(circle at top, #ede9fe 0%, #fff 55%)',
      }}
    >
      <Card
        style={{ width: 420, maxWidth: '100%' }}
        title={
          <Space direction="vertical" size={4}>
            <Typography.Title level={4} style={{ margin: 0 }}>
              Nexus CRM
            </Typography.Title>
            <Typography.Text type="secondary">Accedi per continuare</Typography.Text>
          </Space>
        }
      >
        <Form<LoginFormValues>
          layout="vertical"
          initialValues={{ userId: availableUsers[0]?.id }}
          onFinish={handleFinish}
        >
          <Form.Item
            name="userId"
            label="Profilo"
            rules={[{ required: true, message: 'Seleziona un utente' }]}
          >
            <Select
              placeholder="Seleziona utente"
              options={availableUsers.map((user) => ({
                value: user.id,
                label: `${user.firstName} ${user.lastName} · ${roleLabel(user.role)}`,
              }))}
            />
          </Form.Item>

          <Form.Item>
            <Button type="primary" htmlType="submit" icon={<LoginOutlined />} block size="large">
              Entra
            </Button>
          </Form.Item>
        </Form>
      </Card>
    </div>
  );
};
