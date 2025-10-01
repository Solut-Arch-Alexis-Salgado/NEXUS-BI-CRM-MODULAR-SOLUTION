import type { ReactNode } from 'react';
import { Card, Space, Typography } from 'antd';

interface StatCardProps {
  title: string;
  value: ReactNode;
  description?: ReactNode;
  extra?: ReactNode;
  footer?: ReactNode;
  accentColor?: string;
  children?: ReactNode;
}

const StatCard = ({
  title,
  value,
  description,
  extra,
  footer,
  accentColor = '#111827',
  children,
}: StatCardProps) => (
  <Card
    size="small"
    bodyStyle={{ padding: 16 }}
    style={{
      borderRadius: 12,
      border: '1px solid #e2e8f0',
      background: '#ffffff',
    }}
  >
    <Space direction="vertical" size={10} style={{ width: '100%' }}>
      <Space style={{ justifyContent: 'space-between', width: '100%' }}>
        <Typography.Text type="secondary">{title}</Typography.Text>
        {extra}
      </Space>
      <div style={{ fontSize: 24, fontWeight: 600, color: accentColor }}>{value}</div>
      {description ? (
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          {description}
        </Typography.Text>
      ) : null}
      {children}
      {footer ? <div>{footer}</div> : null}
    </Space>
  </Card>
);

export default StatCard;
