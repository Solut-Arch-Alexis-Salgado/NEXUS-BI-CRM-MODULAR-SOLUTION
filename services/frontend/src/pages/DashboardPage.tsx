import { Card, Col, Row, Space, Table, Typography } from 'antd';
import { KpiCard, PivotTable } from '../components';
import { useDashboardKpis, usePivotData, useTerritoryPerformance } from '../hooks';
import type { KpiValue } from '../types';

const placeholderKpis: KpiValue[] = [
  { key: 'ricavi', label: 'Ricavi (Imponibile)', value: 0, unit: 'currency', scope: 'analitico_full' },
  { key: 'ordini', label: 'Numero Ordini', value: 0, unit: 'count', scope: 'analitico_full' },
  { key: 'quantita_venduta', label: 'Quantità venduta', value: 0, unit: 'quantity', scope: 'analitico_full' },
  { key: 'aov', label: 'Average Order Value', value: 0, unit: 'currency', scope: 'analitico_full' },
];

export const DashboardPage = () => {
  const { kpis, isLoading: kpiLoading } = useDashboardKpis();
  const { data: pivot, columns: pivotColumns, isLoading: pivotLoading } = usePivotData();
  const territoryQuery = useTerritoryPerformance();

  const territoryColumns = [
    {
      title: 'Territorio',
      dataIndex: 'territory',
      key: 'territory',
    },
    {
      title: 'Ricavi',
      dataIndex: 'ricavi',
      key: 'ricavi',
      render: (value: number) => `€${value.toLocaleString('it-IT', { maximumFractionDigits: 0 })}`,
    },
    {
      title: 'Ordini',
      dataIndex: 'ordini',
      key: 'ordini',
      render: (value: number) => value.toLocaleString('it-IT'),
    },
    {
      title: 'Quantità venduta',
      dataIndex: 'quantita_venduta',
      key: 'quantita_venduta',
      render: (value: number) => value.toLocaleString('it-IT'),
    },
    {
      title: 'Share Top Clienti',
      dataIndex: 'topSegmentShare',
      key: 'topSegmentShare',
      render: (value: number) => `${(value * 100).toFixed(1)}%`,
    },
  ];

  const kpiCards = (kpis.length ? kpis : placeholderKpis).map((kpi) => (
    <Col key={kpi.key} xs={24} sm={12} lg={6}>
      <KpiCard kpi={kpi} loading={kpiLoading} />
    </Col>
  ));

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <div>
        <Typography.Title level={3} style={{ marginBottom: 24 }}>
          KPI Commerciali
        </Typography.Title>
        <Row gutter={[16, 16]}>{kpiCards}</Row>
      </div>

      <Card title="Vendite per categoria" bordered>
        <PivotTable data={pivot?.rows ?? []} columnOrder={pivotColumns} loading={pivotLoading} />
      </Card>

      <Card title="Performance per territorio" bordered>
        <Table
          dataSource={territoryQuery.data ?? []}
          loading={territoryQuery.isLoading}
          columns={territoryColumns}
          pagination={false}
          rowKey={(record) => record.territory}
        />
      </Card>
    </Space>
  );
};
