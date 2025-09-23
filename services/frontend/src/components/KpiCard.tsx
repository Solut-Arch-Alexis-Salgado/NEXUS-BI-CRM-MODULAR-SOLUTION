import { ArrowDownOutlined, ArrowUpOutlined } from '@ant-design/icons';
import { Card, Skeleton, Space, Statistic, Tag, Typography } from 'antd';
import type { KpiValue } from '../types';

interface KpiCardProps {
  kpi: KpiValue;
  loading?: boolean;
}

const unitPrefix: Record<KpiValue['unit'], string> = {
  currency: '€',
  count: '',
  ratio: '',
  quantity: '',
};

const formatValue = (value: number, decimals?: number) =>
  value.toLocaleString('it-IT', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

export const KpiCard = ({ kpi, loading }: KpiCardProps) => {
  const isPositive = (kpi.trend ?? 0) >= 0;
  const trendIcon = isPositive ? <ArrowUpOutlined /> : <ArrowDownOutlined />;
  const trendColor = isPositive ? 'green' : 'volcano';

  return (
    <Card bordered hoverable>
      <Skeleton loading={loading} active paragraph={{ rows: 2 }}>
        <Space direction="vertical" size="small" style={{ width: '100%' }}>
          <Typography.Text type="secondary">{kpi.label}</Typography.Text>
          <Statistic
            value={formatValue(kpi.value, kpi.decimals)}
            prefix={unitPrefix[kpi.unit]}
            valueStyle={{ fontSize: 32 }}
          />
          {kpi.trend !== undefined && (
            <Tag color={trendColor} icon={trendIcon}>
              {(kpi.trend * 100).toFixed(1)}% {kpi.comparisonLabel}
            </Tag>
          )}
          {kpi.segment && (
            <Typography.Text type="secondary">Segmento: {kpi.segment}</Typography.Text>
          )}
          {kpi.description && (
            <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
              {kpi.description}
            </Typography.Paragraph>
          )}
        </Space>
      </Skeleton>
    </Card>
  );
};
