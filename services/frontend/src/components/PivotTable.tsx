import { Table } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import type { PivotRow } from '../types';

interface PivotTableProps {
  data: PivotRow[];
  columnOrder: string[];
  loading?: boolean;
  onRowClick?: (row: PivotRow) => void;
}

const currencyFields = new Set(['ricavi', 'ricavi_originali', 'ricavi_imputati', 'aov']);
const integerFields = new Set(['ordini', 'quantita_venduta']);

const formatCell = (key: string, value: string | number | null) => {
  if (value === null || value === undefined) {
    return '—';
  }

  if (typeof value === 'number') {
    if (currencyFields.has(key)) {
      return `€${value.toLocaleString('it-IT', { maximumFractionDigits: 2 })}`;
    }
    if (integerFields.has(key)) {
      return value.toLocaleString('it-IT');
    }
    return value.toLocaleString('it-IT', { maximumFractionDigits: 2 });
  }

  return value;
};

export const PivotTable = ({ data, columnOrder, loading, onRowClick }: PivotTableProps) => {
  const effectiveOrder = columnOrder.length ? columnOrder : data[0] ? Object.keys(data[0]) : [];

  const columns: ColumnsType<PivotRow & { key: number }> = effectiveOrder.map((key) => ({
    title: key,
    dataIndex: key,
    key,
    render: (value: PivotRow[typeof key]) => formatCell(key, value ?? null),
  }));

  const dataSource = data.map((row, index) => ({ key: index, ...row }));

  return (
    <Table
      columns={columns}
      dataSource={dataSource}
      loading={loading}
      pagination={false}
      bordered
      size="small"
      onRow={
        onRowClick
          ? (record: PivotRow & { key: number }) => ({
              onClick: () => onRowClick(record),
              style: { cursor: 'pointer' },
            })
          : undefined
      }
    />
  );
};
