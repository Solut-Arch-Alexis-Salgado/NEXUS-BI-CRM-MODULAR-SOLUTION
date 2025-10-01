import { useMemo } from 'react';
import { Table, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import type { TrendPoint } from '../../types';

interface TrendTableProps {
  data: TrendPoint[];
  loading?: boolean;
}

interface TrendTableRow extends TrendPoint {
  trendSymbol: '↑' | '↓' | '→';
  medianLastSix: number;
}

const formatCurrency = (value: number) =>
  `€${value.toLocaleString('it-IT', { maximumFractionDigits: 0 })}`;

const formatPercentage = (value: number) => {
  const numeric = value * 100;
  const formatted = numeric.toLocaleString('it-IT', { maximumFractionDigits: 1 });
  return `${numeric >= 0 ? '+' : ''}${formatted}%`;
};

const TrendTable = ({ data, loading }: TrendTableProps) => {
  const rows = useMemo<TrendTableRow[]>(() => {
    if (!data.length) {
      return [];
    }
    return data.map((point, index) => {
      const window = data
        .slice(Math.max(0, index - 5), index + 1)
        .map((candidate) => candidate.revenue)
        .sort((a, b) => a - b);
      const mid = Math.floor(window.length / 2);
      const median =
        window.length % 2 === 0
          ? (window[mid - 1] + window[mid]) / 2
          : window[mid] ?? point.revenue;
      const trendSymbol: TrendTableRow['trendSymbol'] =
        point.deltaPct > 0.005 ? '↑' : point.deltaPct < -0.005 ? '↓' : '→';
      return {
        ...point,
        trendSymbol,
        medianLastSix: median,
      } satisfies TrendTableRow;
    });
  }, [data]);

  const columns: ColumnsType<TrendTableRow> = useMemo(
    () => [
      {
        title: 'Periodo',
        dataIndex: 'date',
        key: 'date',
        render: (value: string) => (
          <Typography.Text>{value}</Typography.Text>
        ),
      },
      {
        title: 'Fatturato',
        dataIndex: 'revenue',
        key: 'revenue',
        render: (value: number) => formatCurrency(value),
      },
      {
        title: 'Var €',
        dataIndex: 'deltaAbs',
        key: 'deltaAbs',
        render: (value: number) => (
          <Typography.Text type={value >= 0 ? 'success' : 'danger'}>{
            `${value >= 0 ? '+' : ''}${value.toLocaleString('it-IT', { maximumFractionDigits: 0 })}`
          }</Typography.Text>
        ),
      },
      {
        title: 'Var %',
        dataIndex: 'deltaPct',
        key: 'deltaPct',
        render: (value: number) => (
          <Typography.Text type={value >= 0 ? 'success' : 'danger'}>
            {formatPercentage(value)}
          </Typography.Text>
        ),
      },
      {
        title: 'Trend',
        dataIndex: 'trendSymbol',
        key: 'trendSymbol',
      },
      {
        title: 'Mediana (ultimi 6)',
        dataIndex: 'medianLastSix',
        key: 'medianLastSix',
        render: (value: number) => formatCurrency(value),
      },
    ],
    [],
  );

  return (
    <Table
      size="small"
      pagination={false}
      loading={loading}
      columns={columns}
      dataSource={rows}
      rowKey={(row) => row.date}
    />
  );
};

export default TrendTable;
