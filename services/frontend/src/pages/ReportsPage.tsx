import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, Col, DatePicker, Row, Select, Space, Table, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import type { Dayjs } from 'dayjs';
import { Api } from '../lib';
import { useAuth } from '../context/AuthContext';
import type {
  PipelineSummary,
  PullPipelineMetricsSnapshot,
  PullPipelineSummary,
  TerritoryFilter,
  TrendPoint,
  SeasonalityEntry,
  CategoryMixRow,
  CohortRetentionRow,
  RfmMixSegment,
} from '../types';
import TrendPanel from '../components/analytics/TrendPanel';
import SeasonalityPanel from '../components/analytics/SeasonalityPanel';
import BarByCategory from '../components/analytics/BarByCategory';
import PieMixRfm from '../components/analytics/PieMixRfm';
import CohortPanel from '../components/analytics/CohortPanel';
import TrendMiniCards from '../components/analytics/TrendMiniCards';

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

const ReportsPage = () => {
  const { allowedTerritories } = useAuth();
  const [territory, setTerritory] = useState<TerritoryFilter>('ALL');
  const [range, setRange] = useState<[Dayjs, Dayjs] | null>(null);
  const [cohortScope, setCohortScope] = useState<'weekly' | 'monthly'>('weekly');

  const analyticsParams = useMemo(() => {
    const normalizedTerritory = territory === 'ALL' ? undefined : territory;
    const normalizedRange = range ? `${range[0].format('YYYY-MM-DD')}:${range[1].format('YYYY-MM-DD')}` : undefined;
    return { territory: normalizedTerritory, range: normalizedRange };
  }, [range, territory]);

  const trendQuery = useQuery<TrendPoint[]>({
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
  const mixQuery = useQuery<CategoryMixRow[]>({
    queryKey: ['analytics', 'mix', analyticsParams],
    queryFn: () => Api.getMix(analyticsParams),
  });
  const seasonalityQuery = useQuery<SeasonalityEntry[]>({
    queryKey: ['analytics', 'seasonality', analyticsParams],
    queryFn: () => Api.getSeasonality(analyticsParams),
  });
  const cohortQuery = useQuery<CohortRetentionRow[]>({
    queryKey: ['analytics', 'cohort', cohortScope, analyticsParams],
    queryFn: () => Api.getCohort(cohortScope, analyticsParams),
  });
  const rfmMixQuery = useQuery<RfmMixSegment[]>({
    queryKey: ['analytics', 'mix-rfm'],
    queryFn: () => Api.getRfmMix(),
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

  const trendData = trendQuery.data ?? [];
  const categoryData = mixQuery.data ?? [];
  const seasonalityData = seasonalityQuery.data ?? [];
  const cohortData = cohortQuery.data ?? [];
  const rfmMixData = rfmMixQuery.data ?? [];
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
          <TrendPanel data={trendData} loading={trendQuery.isLoading} />
        </Col>
        <Col xs={24} lg={8}>
          <Space direction="vertical" size={16} style={{ width: '100%' }}>
            <TrendMiniCards data={trendData} loading={trendQuery.isLoading} />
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
        <Col span={24}>
          <SeasonalityPanel
            data={seasonalityData}
            loading={seasonalityQuery.isLoading}
            territory={territory}
          />
        </Col>
      </Row>

      <Row gutter={[24, 24]}>
        <Col xs={24} xl={14}>
          <BarByCategory
            data={categoryData}
            loading={mixQuery.isLoading}
            territory={territory}
          />
        </Col>
        <Col xs={24} xl={10}>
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
      </Row>

      <Row gutter={[24, 24]}>
        <Col xs={24} lg={10}>
          <PieMixRfm data={rfmMixData} loading={rfmMixQuery.isLoading} />
        </Col>
        <Col xs={24} lg={14}>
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
      </Row>

      <Row gutter={[24, 24]}>
        <Col span={24}>
          <CohortPanel
            data={cohortData}
            loading={cohortQuery.isLoading}
            scope={cohortScope}
            onScopeChange={setCohortScope}
          />
        </Col>
      </Row>
    </Space>
  );
};

export default ReportsPage;
