import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Card,
  Col,
  DatePicker,
  Row,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import type { Dayjs } from 'dayjs';
import { Api } from '../lib';
import { useAuth } from '../context/AuthContext';
import type {
  PipelineSummary,
  PullPipelineMetricsSnapshot,
  PullPipelineSummary,
  TerritoryFilter,
} from '../types';

interface TrendRow {
  date: string;
  revenue: number;
}

interface TopCustomerRow {
  customerId: string;
  customerName: string;
  territory: string;
  revenue: number;
}

interface TopProductRow {
  sku: string;
  name: string;
  revenue: number;
  orders: number;
}

interface MixRow {
  category: string;
  territory: string;
  share: number;
}

interface SeasonalityRow {
  month: string;
  current: number;
  previous: number;
}

interface CohortRow {
  cohort: string;
  weeks: number[];
}

const SimpleLineChart = ({ data }: { data: TrendRow[] }) => {
  if (!data.length) {
    return <Typography.Text type="secondary">Dati insufficienti per il grafico</Typography.Text>;
  }
  const max = Math.max(...data.map((point) => point.revenue));
  const min = Math.min(...data.map((point) => point.revenue));
  const range = Math.max(max - min, 1);
  const points = data.map((point, index) => {
    const x = (index / Math.max(data.length - 1, 1)) * 100;
    const normalized = (point.revenue - min) / range;
    const y = 90 - normalized * 70;
    return `${x},${y}`;
  });
  const areaPoints = `0,100 ${points.join(' ')} 100,100`;
  return (
    <div style={{ width: '100%', height: 220 }}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{ width: '100%', height: '100%' }}>
        <polyline
          points={areaPoints}
          fill="rgba(124, 58, 237, 0.1)"
          stroke="none"
        />
        <polyline
          points={points.join(' ')}
          fill="none"
          stroke="#7c3aed"
          strokeWidth={2}
          strokeLinecap="round"
        />
      </svg>
      <Space style={{ justifyContent: 'space-between', width: '100%', marginTop: 8 }}>
        <Typography.Text type="secondary">{data[0]?.date}</Typography.Text>
        <Typography.Text type="secondary">{data[data.length - 1]?.date}</Typography.Text>
      </Space>
    </div>
  );
};

const ReportsPage = () => {
  const { allowedTerritories } = useAuth();
  const [territory, setTerritory] = useState<TerritoryFilter>('ALL');
  const [range, setRange] = useState<[Dayjs, Dayjs] | null>(null);

  const analyticsParams = useMemo(() => {
    const normalizedTerritory = territory === 'ALL' ? undefined : territory;
    const normalizedRange = range ? `${range[0].format('YYYY-MM-DD')}:${range[1].format('YYYY-MM-DD')}` : undefined;
    return { territory: normalizedTerritory, range: normalizedRange };
  }, [range, territory]);

  const trendQuery = useQuery({
    queryKey: ['analytics', 'trend', analyticsParams],
    queryFn: () => Api.getTrend(analyticsParams),
  });
  const topCustomersQuery = useQuery({
    queryKey: ['analytics', 'top-customers', analyticsParams],
    queryFn: () => Api.getTopCustomers(analyticsParams),
  });
  const topProductsQuery = useQuery({
    queryKey: ['analytics', 'top-products', analyticsParams],
    queryFn: () => Api.getTopProducts(analyticsParams),
  });
  const mixQuery = useQuery({
    queryKey: ['analytics', 'mix', analyticsParams],
    queryFn: () => Api.getMix(analyticsParams),
  });
  const seasonalityQuery = useQuery({
    queryKey: ['analytics', 'seasonality', analyticsParams],
    queryFn: () => Api.getSeasonality(analyticsParams),
  });
  const cohortQuery = useQuery({
    queryKey: ['analytics', 'cohort', analyticsParams],
    queryFn: () => Api.getCohort(analyticsParams),
  });
  const pushSummaryQuery = useQuery({
    queryKey: ['analytics', 'pipeline-summary', 'reports', 'PUSH'],
    queryFn: async () => (await Api.getPipelineSummary('PUSH')) as PipelineSummary,
  });
  const pullSummaryQuery = useQuery({
    queryKey: ['analytics', 'pipeline-summary', 'reports', 'PULL'],
    queryFn: async () => (await Api.getPipelineSummary('PULL')) as PullPipelineSummary,
  });
  const pullMetricsQuery = useQuery({
    queryKey: ['analytics', 'pipeline-metrics', 'reports', 'PULL'],
    queryFn: async () => (await Api.getPipelineMetrics('PULL')) as PullPipelineMetricsSnapshot[],
  });

  const territoryOptions = [{ value: 'ALL', label: 'Tutti i territori' }].concat(
    allowedTerritories.map((value) => ({ value, label: value })),
  );

  const trendData = (trendQuery.data as TrendRow[] | undefined) ?? [];
  const pullActiveValue = (pullMetricsQuery.data ?? []).reduce((sum, row) => sum + row.totalValue, 0);
  const newClientsPush = pushSummaryQuery.data?.stageCounts['NUOVI'] ?? 0;
  const formatCurrency = (value: number) => `€${value.toLocaleString('it-IT', { maximumFractionDigits: 0 })}`;

  const customerColumns: ColumnsType<TopCustomerRow> = [
    { title: 'Cliente', dataIndex: 'customerName', key: 'customerName' },
    { title: 'Territorio', dataIndex: 'territory', key: 'territory' },
    {
      title: 'Fatturato',
      dataIndex: 'revenue',
      key: 'revenue',
      render: (value: number) => `€${value.toLocaleString('it-IT', { maximumFractionDigits: 0 })}`,
    },
  ];

  const productColumns: ColumnsType<TopProductRow> = [
    { title: 'SKU', dataIndex: 'sku', key: 'sku' },
    { title: 'Prodotto', dataIndex: 'name', key: 'name' },
    {
      title: 'Fatturato',
      dataIndex: 'revenue',
      key: 'revenue',
      render: (value: number) => `€${value.toLocaleString('it-IT', { maximumFractionDigits: 0 })}`,
    },
    { title: 'Ordini', dataIndex: 'orders', key: 'orders' },
  ];

  const mixColumns: ColumnsType<MixRow> = [
    { title: 'Categoria', dataIndex: 'category', key: 'category' },
    { title: 'Territorio', dataIndex: 'territory', key: 'territory' },
    {
      title: 'Quota',
      dataIndex: 'share',
      key: 'share',
      render: (value: number) => `${Math.round(value * 100)}%`,
    },
  ];

  const seasonalityColumns: ColumnsType<SeasonalityRow> = [
    { title: 'Mese', dataIndex: 'month', key: 'month' },
    {
      title: 'Anno corrente',
      dataIndex: 'current',
      key: 'current',
      render: (value: number) => `€${value.toLocaleString('it-IT', { maximumFractionDigits: 0 })}`,
    },
    {
      title: 'Anno precedente',
      dataIndex: 'previous',
      key: 'previous',
      render: (value: number) => `€${value.toLocaleString('it-IT', { maximumFractionDigits: 0 })}`,
    },
  ];

  const cohortColumns: ColumnsType<CohortRow> = [
    { title: 'Cohort', dataIndex: 'cohort', key: 'cohort' },
    {
      title: 'Retenzione',
      dataIndex: 'weeks',
      key: 'weeks',
      render: (values: number[]) => (
        <Space>
          {values.map((value, index) => (
            <Tag key={index} color={value > 0.45 ? 'green' : value > 0.35 ? 'orange' : 'red'}>
              W{index + 1}: {Math.round(value * 100)}%
            </Tag>
          ))}
        </Space>
      ),
    },
  ];

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <Space align="center" style={{ justifyContent: 'space-between', width: '100%' }}>
        <Typography.Title level={3} style={{ marginBottom: 0 }}>
          Insight supervisore
        </Typography.Title>
        <Space>
          <Select
            value={territory}
            options={territoryOptions}
            onChange={(value) => setTerritory(value as TerritoryFilter)}
            style={{ minWidth: 200 }}
          />
          <DatePicker.RangePicker
            value={range ?? undefined}
            onChange={(value) => setRange(value ? [value[0]!, value[1]!] : null)}
          />
        </Space>
      </Space>

      <Row gutter={[24, 24]}>
        <Col xs={24} lg={16}>
          <Card title="Trend fatturato" loading={trendQuery.isLoading}>
            <SimpleLineChart data={trendData} />
          </Card>
        </Col>
        <Col xs={24} lg={8}>
          <Space direction="vertical" size={16} style={{ width: '100%' }}>
            <Card
              title="Fatturato Clienti Attivi (PULL)"
              loading={pullMetricsQuery.isLoading || pullSummaryQuery.isLoading}
            >
              <Space direction="vertical" size={4} style={{ width: '100%' }}>
                <Typography.Title level={3} style={{ margin: 0 }}>
                  {formatCurrency(pullActiveValue)}
                </Typography.Title>
                <Typography.Text type="secondary">
                  Clienti attivi monitorati: {pullSummaryQuery.data?.totalClients ?? 0}
                </Typography.Text>
              </Space>
            </Card>
            <Card title="Clienti Nuovi (PUSH)" loading={pushSummaryQuery.isLoading}>
              <Space direction="vertical" size={4} style={{ width: '100%' }}>
                <Typography.Title level={3} style={{ margin: 0 }}>
                  {newClientsPush.toLocaleString('it-IT')}
                </Typography.Title>
                <Typography.Text type="secondary">Lead nello stage Nuovi</Typography.Text>
              </Space>
            </Card>
          </Space>
        </Col>
      </Row>

      <Row gutter={[24, 24]}>
        <Col xs={24} lg={12}>
          <Card title="Mix categorie" loading={mixQuery.isLoading}>
            <Table
              size="small"
              pagination={false}
              columns={mixColumns}
              dataSource={(mixQuery.data as MixRow[] | undefined) ?? []}
              rowKey={(row) => `${row.category}-${row.territory}`}
            />
          </Card>
        </Col>
        <Col xs={24} lg={12}>
          <Card title="Top clienti" loading={topCustomersQuery.isLoading}>
            <Table
              size="small"
              pagination={false}
              columns={customerColumns}
              dataSource={(topCustomersQuery.data as TopCustomerRow[] | undefined) ?? []}
              rowKey={(row) => row.customerId}
            />
          </Card>
        </Col>
        <Col xs={24} lg={12}>
          <Card title="Top prodotti" loading={topProductsQuery.isLoading}>
            <Table
              size="small"
              pagination={false}
              columns={productColumns}
              dataSource={(topProductsQuery.data as TopProductRow[] | undefined) ?? []}
              rowKey={(row) => row.sku}
            />
          </Card>
        </Col>
        <Col xs={24} lg={12}>
          <Card title="Stagionalità" loading={seasonalityQuery.isLoading}>
            <Table
              size="small"
              pagination={false}
              columns={seasonalityColumns}
              dataSource={(seasonalityQuery.data as SeasonalityRow[] | undefined) ?? []}
              rowKey={(row) => row.month}
            />
          </Card>
        </Col>
        <Col xs={24} lg={12}>
          <Card title="Cohort" loading={cohortQuery.isLoading}>
            <Table
              size="small"
              pagination={false}
              columns={cohortColumns}
              dataSource={(cohortQuery.data as CohortRow[] | undefined) ?? []}
              rowKey={(row) => row.cohort}
            />
          </Card>
        </Col>
      </Row>
    </Space>
  );
};

export default ReportsPage;
