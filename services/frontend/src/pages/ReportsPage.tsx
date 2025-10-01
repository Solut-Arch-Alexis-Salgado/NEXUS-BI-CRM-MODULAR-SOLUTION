import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowDownOutlined, ArrowUpOutlined, SwapOutlined } from '@ant-design/icons';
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
import RfmMix from '../components/analytics/RfmMix';
import CohortPanel from '../components/analytics/CohortPanel';
import StatCard from '../components/analytics/StatCard';
import { formatCurrencyIt } from '../lib/format';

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

type TrendLevel =
  | 'strongPositive'
  | 'mediumPositive'
  | 'flat'
  | 'mediumNegative'
  | 'strongNegative';

interface TrendStrength {
  level: TrendLevel;
  score: number;
}

const formatPercentage = (value: number | null | undefined) => {
  if (value === undefined || value === null) {
    return '—';
  }
  const percentage = value * 100;
  const formatted = percentage.toLocaleString('it-IT', { maximumFractionDigits: 1 });
  return `${percentage >= 0 ? '+' : ''}${formatted}%`;
};

const computeTrendStrength = (points: TrendPoint[]): TrendStrength => {
  const window = points.slice(-6);
  if (window.length < 2) {
    return { level: 'flat', score: 0 };
  }
  const xs = window.map((_, index) => index + 1);
  const ys = window.map((point) => point.revenue);
  const n = xs.length;
  const meanX = xs.reduce((sum, value) => sum + value, 0) / n;
  const meanY = ys.reduce((sum, value) => sum + value, 0) / n;
  const numerator = xs.reduce((acc, value, index) => acc + (value - meanX) * (ys[index] - meanY), 0);
  const denominator = xs.reduce((acc, value) => acc + Math.pow(value - meanX, 2), 0) || 1;
  const slope = numerator / denominator;
  const intercept = meanY - slope * meanX;
  const ssTot = ys.reduce((acc, value) => acc + Math.pow(value - meanY, 2), 0);
  const ssRes = ys.reduce((acc, value, index) => {
    const predicted = slope * xs[index] + intercept;
    return acc + Math.pow(value - predicted, 2);
  }, 0);
  const determination = ssTot === 0 ? 1 : 1 - ssRes / ssTot;
  const normalizedSlope = meanY === 0 ? 0 : slope / meanY;
  const rawScore = normalizedSlope * determination * 100;
  const score = Number.isFinite(rawScore) ? rawScore : 0;

  let level: TrendLevel = 'flat';
  if (score >= 6) level = 'strongPositive';
  else if (score >= 2) level = 'mediumPositive';
  else if (score <= -6) level = 'strongNegative';
  else if (score <= -2) level = 'mediumNegative';

  return { level, score };
};

const levelConfig: Record<TrendLevel, { label: string; accent: string; badgeColor: string }> = {
  strongPositive: { label: 'Forte crescita', accent: '#16a34a', badgeColor: '#dcfce7' },
  mediumPositive: { label: 'Crescita moderata', accent: '#22c55e', badgeColor: '#ecfdf5' },
  flat: { label: 'Stabile', accent: '#0f172a', badgeColor: '#e2e8f0' },
  mediumNegative: { label: 'Flessione moderata', accent: '#f97316', badgeColor: '#fef3c7' },
  strongNegative: { label: 'Forte flessione', accent: '#ef4444', badgeColor: '#fee2e2' },
};

const ReportsPage = () => {
  const { allowedTerritories } = useAuth();
  const [territory, setTerritory] = useState<TerritoryFilter>('ALL');
  const [range, setRange] = useState<[Dayjs, Dayjs] | null>(null);
  const [cohortScope, setCohortScope] = useState<'weekly' | 'monthly'>('weekly');
  const [activeTrendPoint, setActiveTrendPoint] = useState<TrendPoint | null>(null);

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

  const lastTrendPoint = trendData.at(-1) ?? null;
  const referenceTrendPoint = activeTrendPoint ?? lastTrendPoint;
  const variationPct = referenceTrendPoint?.deltaPct ?? null;
  const variationAbs = referenceTrendPoint?.deltaAbs ?? null;
  const VariationIconComponent = variationPct === null
    ? SwapOutlined
    : variationPct > 0.001
    ? ArrowUpOutlined
    : variationPct < -0.001
    ? ArrowDownOutlined
    : SwapOutlined;
  const variationColor =
    variationPct === null
      ? '#64748b'
      : variationPct > 0.001
      ? '#16a34a'
      : variationPct < -0.001
      ? '#ef4444'
      : '#64748b';
  const movingAverage = referenceTrendPoint?.movingAvg3 ?? null;
  const trendStrength = computeTrendStrength(trendData);
  const strengthConfig = levelConfig[trendStrength.level];
  const strengthScoreLabel = `${trendStrength.score >= 0 ? '+' : ''}${trendStrength.score.toFixed(1)} pt`;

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
          <TrendPanel
            data={trendData}
            loading={trendQuery.isLoading}
            onActivePointChange={setActiveTrendPoint}
          />
        </Col>
        <Col xs={24} lg={8}>
          <Space direction="vertical" size={16} style={{ width: '100%' }}>
            <StatCard
              title="Fatturato Clienti Attivi (PULL)"
              value={formatCurrencyIt(pullActiveValue)}
              description={`Clienti attivi monitorati: ${pullSummaryQuery.data?.totalClients ?? 0}`}
            />
            <StatCard
              title="Clienti Nuovi (PUSH)"
              value={newClientsPush.toLocaleString('it-IT')}
              description="Lead nello stage Nuovi"
            />
            <StatCard
              title="Var% ultimo periodo"
              value={
                <Space size={8} align="center">
                  <span>{formatPercentage(variationPct)}</span>
                  <VariationIconComponent style={{ color: variationColor, fontSize: 16 }} />
                </Space>
              }
              description={referenceTrendPoint ? `Periodo: ${referenceTrendPoint.date}` : undefined}
              footer={
                variationAbs !== null
                  ? (
                      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                        Var €: {variationAbs >= 0 ? '+' : ''}
                        {Math.round(variationAbs).toLocaleString('it-IT')}
                      </Typography.Text>
                    )
                  : undefined
              }
            />
            <StatCard
              title="Media mobile (3)"
              value={formatCurrencyIt(movingAverage ?? null)}
              description="Basata sugli ultimi tre periodi"
            />
            <StatCard
              title="Forza trend"
              value={strengthConfig.label}
              accentColor={strengthConfig.accent}
              footer={
                <Space size={6} align="center">
                  {trendStrength.level === 'flat' ? (
                    <SwapOutlined style={{ color: strengthConfig.accent }} />
                  ) : trendStrength.level === 'strongNegative' || trendStrength.level === 'mediumNegative' ? (
                    <ArrowDownOutlined style={{ color: strengthConfig.accent }} />
                  ) : (
                    <ArrowUpOutlined style={{ color: strengthConfig.accent }} />
                  )}
                  <Typography.Text strong style={{ color: strengthConfig.accent }}>
                    {strengthScoreLabel}
                  </Typography.Text>
                </Space>
              }
            >
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                Calcolata su regressione lineare degli ultimi 6 periodi
              </Typography.Text>
            </StatCard>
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
          <RfmMix data={rfmMixData} loading={rfmMixQuery.isLoading} />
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
