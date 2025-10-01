import { useState } from 'react';
import { Card, Radio, Space, Typography } from 'antd';
import type { TrendPoint, TrendViewMode } from '../../types';
import TrendChart from './TrendChart';
import TrendTable from './TrendTable';

interface TrendPanelProps {
  data: TrendPoint[];
  loading?: boolean;
}

const TrendPanel = ({ data, loading }: TrendPanelProps) => {
  const [viewMode, setViewMode] = useState<TrendViewMode>('value');

  return (
    <Card title="Trend fatturato" loading={loading}>
      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        <Space style={{ justifyContent: 'space-between', width: '100%' }}>
          <Typography.Text type="secondary">
            Analisi delle ultime serie temporali con media mobile a 3 periodi.
          </Typography.Text>
          <Radio.Group
            optionType="button"
            value={viewMode}
            onChange={(event) => setViewMode(event.target.value as TrendViewMode)}
          >
            <Radio.Button value="value">Valore</Radio.Button>
            <Radio.Button value="deltaPct">Var %</Radio.Button>
            <Radio.Button value="both">Entrambi</Radio.Button>
          </Radio.Group>
        </Space>
        <TrendChart data={data} viewMode={viewMode} />
        <TrendTable data={data} loading={loading} />
      </Space>
    </Card>
  );
};

export default TrendPanel;
