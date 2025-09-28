import { useState } from 'react';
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
import type { Territory } from '../types';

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

export const ReportsPage = () => {
  const { allowedTerritories } = useAuth();
  const [territory, setTerritory] = useState<Territory | 'ALL'>('ALL');
  const [range, setRange] = useState<[Dayjs, Dayjs] | null>(null);

  const trendQuery = useQuery(['analytics', 'trend'], () => Api.getTrend());
  const topCustomersQuery = useQuery(['analytics', 'top-customers', territory], () => Api.getTopCustomers());
  const topProductsQuery = useQuery(['analytics', 'top-products'], () => Api.getTopProducts());
  const mixQuery = useQuery(['analytics', 'mix'], () => Api.getMix());
  const seasonalityQuery = useQuery(['analytics', 'seasonality'], () => Api.getSeasonality());
  const cohortQuery = useQuery(['analytics', 'cohort'], () => Api.getCohort());

  const territoryOptions = [{ value: 'ALL', label: 'Tutti i territori' }].concat(
    allowedTerritories.map((value) => ({ value, label: value })),
  );

  const trendColumns: ColumnsType<TrendRow> = [
    { title: 'Periodo', dataIndex: 'date', key: 'date' },
    {
      title: 'Fatturato',
      dataIndex: 'revenue',
      key: 'revenue',
      render: (value: number) => `€${value.toLocaleString('it-IT', { maximumFractionDigits: 0 })}`,
    },
  ];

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
            onChange={(value) => setTerritory(value as Territory | 'ALL')}
            style={{ minWidth: 200 }}
          />
          <DatePicker.RangePicker
            value={range ?? undefined}
            onChange={(value) => setRange(value ? [value[0]!, value[1]!] : null)}
          />
        </Space>
      </Space>

      <Row gutter={[24, 24]}>
        <Col xs={24} lg={12}>
          <Card title="Trend fatturato" loading={trendQuery.isLoading}>
            <Table
              size="small"
              pagination={false}
              columns={trendColumns}
              dataSource={(trendQuery.data as TrendRow[] | undefined) ?? []}
              rowKey={(row) => row.date}
            />
          </Card>
        </Col>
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
