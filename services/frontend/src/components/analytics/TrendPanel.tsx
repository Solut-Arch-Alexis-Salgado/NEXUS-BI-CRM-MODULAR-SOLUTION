import { useCallback, useEffect, useRef, useState } from 'react';
import { Card, Radio, Space, Typography } from 'antd';
import type { TrendPoint, TrendViewMode } from '../../types';
import TrendChart from './TrendChart';
import TrendTable from './TrendTable';

interface TrendPanelProps {
  data: TrendPoint[];
  loading?: boolean;
  onActivePointChange?: (point: TrendPoint | null) => void;
}

const TrendPanel = ({ data, loading, onActivePointChange }: TrendPanelProps) => {
  const [viewMode, setViewMode] = useState<TrendViewMode>('value');
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const hoverTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearHoverTimeout = useCallback(() => {
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
      hoverTimeoutRef.current = null;
    }
  }, []);

  const handleActiveIndexChange = useCallback(
    (index: number | null) => {
      clearHoverTimeout();
      hoverTimeoutRef.current = setTimeout(() => {
        setActiveIndex(index);
        const point = index !== null ? data[index] ?? null : null;
        onActivePointChange?.(point);
      }, 80);
    },
    [clearHoverTimeout, data, onActivePointChange],
  );

  useEffect(() => {
    setActiveIndex(null);
    onActivePointChange?.(null);
    return () => {
      clearHoverTimeout();
    };
  }, [clearHoverTimeout, data, onActivePointChange]);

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
        <TrendChart
          data={data}
          viewMode={viewMode}
          activeIndex={activeIndex}
          onActiveIndexChange={handleActiveIndexChange}
        />
        <TrendTable data={data} loading={loading} />
      </Space>
    </Card>
  );
};

export default TrendPanel;
