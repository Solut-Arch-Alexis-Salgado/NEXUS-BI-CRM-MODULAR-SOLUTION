import { useMemo } from 'react';
import { Table } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import type { SeasonalityEntry } from '../../types';

interface SeasonalityTableProps {
  data: SeasonalityEntry[];
  loading?: boolean;
}

interface SeasonalityRow extends SeasonalityEntry {
  id: string;
}

const formatCurrency = (value: number) =>
  `€${value.toLocaleString('it-IT', { maximumFractionDigits: 0 })}`;

const SeasonalityTable = ({ data, loading }: SeasonalityTableProps) => {
  const rows = useMemo<SeasonalityRow[]>(
    () =>
      data
        .map((item) => ({ ...item, id: `${item.year}-${item.month}` }))
        .sort((a, b) =>
          a.year === b.year ? a.month - b.month : a.year - b.year,
        ),
    [data],
  );

  const columns: ColumnsType<SeasonalityRow> = useMemo(
    () => [
      { title: 'Anno', dataIndex: 'year', key: 'year' },
      {
        title: 'Mese',
        dataIndex: 'month',
        key: 'month',
        render: (value: number) => value.toString().padStart(2, '0'),
      },
      {
        title: 'Valore',
        dataIndex: 'value',
        key: 'value',
        render: (value: number) => formatCurrency(value),
      },
      {
        title: 'Coef',
        dataIndex: 'coef',
        key: 'coef',
        render: (value: number) => value.toFixed(2),
      },
      {
        title: 'Dev. Std',
        dataIndex: 'stdev',
        key: 'stdev',
        render: (value: number) => value.toFixed(2),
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
      rowKey={(row) => row.id}
    />
  );
};

export default SeasonalityTable;
