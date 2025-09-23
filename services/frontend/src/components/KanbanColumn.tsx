import { CalendarOutlined, EuroOutlined } from '@ant-design/icons';
import { Card, List, Progress, Space, Tag, Typography } from 'antd';
import type { PipelineColumn } from '../types';

interface KanbanColumnProps {
  column: PipelineColumn;
  loading?: boolean;
}

const statusColor: Record<string, string> = {
  NEW: 'geekblue',
  CONTACTED: 'blue',
  QUALIFIED: 'gold',
  PROPOSAL_SENT: 'orange',
  NEGOTIATION: 'purple',
  WON: 'green',
  LOST: 'red',
};

const dateFormatter = new Intl.DateTimeFormat('it-IT', {
  day: '2-digit',
  month: 'short',
});

export const KanbanColumn = ({ column, loading }: KanbanColumnProps) => (
  <Card
    title={
      <Space direction="vertical" size={4} style={{ width: '100%' }}>
        <Space align="center" style={{ justifyContent: 'space-between', width: '100%' }}>
          <Typography.Text strong>{column.stage.label}</Typography.Text>
          <Tag color={statusColor[column.stage.status] ?? 'blue'}>{column.stage.status}</Tag>
        </Space>
        <Typography.Text type="secondary">
          {column.leads.length} lead · Weighted €
          {Math.round(column.totalValue * column.stage.probability).toLocaleString('it-IT')}
        </Typography.Text>
      </Space>
    }
    loading={loading}
    bordered
    style={{ minHeight: 360 }}
  >
    <List
      dataSource={column.leads}
      renderItem={(lead) => (
        <List.Item
          key={lead.id}
          style={{ borderRadius: 8, background: '#f7f7f9', padding: '12px 16px', marginBottom: 12 }}
        >
          <Space direction="vertical" size={6} style={{ width: '100%' }}>
            <Typography.Text strong>{lead.title}</Typography.Text>
            <Space size="small">
              <EuroOutlined />
              <Typography.Text>€{(lead.value ?? 0).toLocaleString('it-IT')}</Typography.Text>
            </Space>
            {lead.expectedCloseDate && (
              <Space size="small">
                <CalendarOutlined />
                <Typography.Text type="secondary">
                  Chiusura prevista{' '}
                  {dateFormatter.format(new Date(lead.expectedCloseDate))}
                </Typography.Text>
              </Space>
            )}
            <Progress percent={Math.round((lead.probability ?? column.stage.probability) * 100)} size="small" showInfo={false} />
          </Space>
        </List.Item>
      )}
    />
  </Card>
);
