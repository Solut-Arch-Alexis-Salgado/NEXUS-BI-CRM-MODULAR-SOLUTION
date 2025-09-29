import { useMemo, useState } from 'react';
import { Card, Col, Drawer, List, Row, Segmented, Space, Table, Typography } from 'antd';
import type {
  KpiValue,
  PivotRow,
  ScopeKey,
  SegmentKey,
  Lead,
  TerritoryPerformance,
  MetricKey,
  PivotQuery,
} from '../types';
import { KpiCard, PivotTable } from '../components';
import { useDashboardKpis, useLeads, usePivotData, useTerritoryPerformance } from '../hooks';
import { useAuth } from '../context/AuthContext';

const kpiFallback: KpiValue[] = [
  { key: 'ricavi', code: 'ricavi', label: 'Ricavi', value: 0, unit: 'currency', scope: 'analitico_full' },
  { key: 'ordini', code: 'ordini', label: 'Numero ordini', value: 0, unit: 'count', scope: 'analitico_full' },
  {
    key: 'quantita_venduta',
    code: 'quantita_venduta',
    label: 'Quantità venduta',
    value: 0,
    unit: 'quantity',
    scope: 'analitico_full',
  },
  { key: 'aov', code: 'aov', label: 'Average Order Value', value: 0, unit: 'currency', scope: 'analitico_full' },
];

const scopeOptions = [
  { label: 'Analitico', value: 'analitico_full' },
  { label: 'Contabile', value: 'contabile' },
];

const segmentOptions = [
  { label: 'Tutti i clienti', value: 'all' },
  { label: 'Top clienti 90gg', value: 'top_clienti_90d' },
];

const timeDimensionOptions = [
  { label: 'Mese', value: 'mese' },
  { label: 'Periodo', value: 'periodo_dato' },
];

const groupDimensionOptions = [
  { label: 'Categoria', value: 'categoria' },
  { label: 'Classe prodotto', value: 'classe_prodotto' },
];

const DashboardPage = () => {
  const { hasTerritoryAccess, activeTerritory } = useAuth();
  const [scope, setScope] = useState<ScopeKey>('analitico_full');
  const [segment, setSegment] = useState<'all' | SegmentKey>('all');
  const [timeDimension, setTimeDimension] = useState<'mese' | 'periodo_dato'>('mese');
  const [groupDimension, setGroupDimension] = useState<'categoria' | 'classe_prodotto'>('categoria');
  const [drillRow, setDrillRow] = useState<PivotRow | null>(null);

  const kpisQuery = useDashboardKpis({
    scope,
    segment: segment === 'all' ? undefined : segment,
  });

  const pivotQuery = useMemo(() => {
    const measures: MetricKey[] =
      scope === 'contabile'
        ? ['ricavi_originali', 'ricavi_imputati', 'ordini']
        : ['ricavi', 'ordini', 'aov'];
    return {
      dimensions: [timeDimension, groupDimension],
      measures,
      limit: 50,
    } satisfies PivotQuery;
  }, [groupDimension, scope, timeDimension]);

  const pivotData = usePivotData(pivotQuery);
  const leadsQuery = useLeads();
  const territoryQuery = useTerritoryPerformance();

  const territoryRows = useMemo(() => {
    return (territoryQuery.data ?? []).filter((row: TerritoryPerformance) => {
      if (!hasTerritoryAccess(row.territory)) {
        return false;
      }
      if (activeTerritory !== 'ALL' && row.territory !== activeTerritory) {
        return false;
      }
      return true;
    });
  }, [territoryQuery.data, hasTerritoryAccess, activeTerritory]);

  const drillLeads = useMemo(() => {
    if (!drillRow) {
      return [];
    }
    const leads: Lead[] = leadsQuery.data ?? [];
    return leads.filter((lead: Lead) => {
      let matchesCategory = true;
      const dimensionValue = drillRow[groupDimension];
      if (dimensionValue && typeof dimensionValue === 'string') {
        matchesCategory = (lead.productInterests ?? []).some((interest) =>
          interest.toLowerCase().includes(dimensionValue.toLowerCase())
        );
      }
      let matchesPeriod = true;
      const periodValue = drillRow[timeDimension];
      if (timeDimension === 'mese' && periodValue && typeof periodValue === 'string') {
        matchesPeriod = (lead.expectedCloseDate ?? '').startsWith(periodValue);
      }
      return matchesCategory && matchesPeriod;
    });
  }, [drillRow, groupDimension, leadsQuery.data, timeDimension]);

  const territoryColumns = [
    { title: 'Territorio', dataIndex: 'territory', key: 'territory' },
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
      title: 'Top clienti',
      dataIndex: 'topSegmentShare',
      key: 'topSegmentShare',
      render: (value: number) => `${(value * 100).toFixed(1)}%`,
    },
  ];

  const kpisToDisplay = kpisQuery.kpis.length ? kpisQuery.kpis : kpiFallback;

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <Row justify="space-between" align="middle">
        <Col>
          <Typography.Title level={3} style={{ marginBottom: 0 }}>
            Dashboard commerciale
          </Typography.Title>
          <Typography.Text type="secondary">
            Monitoraggio KPI e analisi dinamica per il territorio selezionato.
          </Typography.Text>
        </Col>
        <Col>
          <Space>
            <Segmented
              options={scopeOptions}
              value={scope}
              onChange={(value: string | number) => setScope(value as ScopeKey)}
            />
            <Segmented
              options={segmentOptions}
              value={segment}
              onChange={(value: string | number) => setSegment(value as 'all' | SegmentKey)}
            />
          </Space>
        </Col>
      </Row>

      <Row gutter={[16, 16]}>
        {kpisToDisplay.map((kpi: KpiValue) => (
          <Col key={kpi.key} xs={24} sm={12} lg={6}>
            <KpiCard kpi={kpi} loading={kpisQuery.isLoading} />
          </Col>
        ))}
      </Row>

      <Card
        title="Explorer vendite"
        extra={
          <Space>
            <Segmented
              options={timeDimensionOptions}
              value={timeDimension}
              onChange={(value: string | number) =>
                setTimeDimension(value as 'mese' | 'periodo_dato')
              }
            />
            <Segmented
              options={groupDimensionOptions}
              value={groupDimension}
              onChange={(value: string | number) =>
                setGroupDimension(value as 'categoria' | 'classe_prodotto')
              }
            />
          </Space>
        }
      >
        <Typography.Paragraph type="secondary" style={{ marginBottom: 16 }}>
          Clicca su una riga per analizzare i lead associati.
        </Typography.Paragraph>
        <PivotTable
          data={pivotData.data?.rows ?? []}
          columnOrder={pivotData.columns}
          loading={pivotData.isLoading}
          onRowClick={(record) => {
            const { key, ...row } = record as PivotRow & { key?: number };
            setDrillRow(row);
          }}
        />
      </Card>

      <Card title="Performance per territorio">
        <Table
          dataSource={territoryRows}
          loading={territoryQuery.isLoading}
          columns={territoryColumns}
          rowKey={(record: TerritoryPerformance) => record.territory}
          pagination={false}
        />
      </Card>

      <Drawer
        title="Drill-down lead"
        placement="right"
        width={420}
        open={Boolean(drillRow)}
        onClose={() => setDrillRow(null)}
      >
        {drillRow ? (
          <Space direction="vertical" size="middle" style={{ width: '100%' }}>
            <Typography.Text type="secondary">
              Dimensioni selezionate: {groupDimension} – {String(drillRow[groupDimension] ?? 'n/d')}
            </Typography.Text>
            <List
              dataSource={drillLeads}
              locale={{ emptyText: 'Nessun lead corrispondente' }}
              renderItem={(lead: Lead) => (
                <List.Item>
                  <Space direction="vertical" size={2} style={{ width: '100%' }}>
                    <Typography.Text strong>{lead.title}</Typography.Text>
                    <Typography.Text type="secondary">
                      Stato: {lead.status} · €{(lead.value ?? 0).toLocaleString('it-IT', { maximumFractionDigits: 0 })}
                    </Typography.Text>
                  </Space>
                </List.Item>
              )}
            />
          </Space>
        ) : null}
      </Drawer>
    </Space>
  );
};

export default DashboardPage;
