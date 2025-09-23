import { Card, Col, Row, Space, Typography } from 'antd';
import { KpiCard, PivotTable } from '../components';
import { useDashboardKpis, usePivotData } from '../hooks';
import type { PivotQuery } from '../types';

const pivotByPeriodo: PivotQuery = {
  dimensions: ['periodo_dato', 'categoria'],
  measures: ['ricavi_originali', 'ricavi_imputati'],
};

export const AnalyticsPage = () => {
  const contabileKpis = useDashboardKpis({ scope: 'contabile', metricKeys: ['ricavi_originali', 'ricavi_imputati', 'ordini'] });
  const pivot = usePivotData(pivotByPeriodo);

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <Typography.Title level={3}>Analisi Contabile</Typography.Title>

      <Row gutter={[16, 16]}>
        {contabileKpis.kpis.map((kpi) => (
          <Col key={kpi.key} xs={24} sm={12} lg={8}>
            <KpiCard kpi={kpi} loading={contabileKpis.isLoading} />
          </Col>
        ))}
      </Row>

      <Card title="Ricavi originali vs imputati per categoria e periodo">
        <PivotTable
          data={pivot.data?.rows ?? []}
          columnOrder={pivot.columns}
          loading={pivot.isLoading}
        />
      </Card>
    </Space>
  );
};
