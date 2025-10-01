import { useMemo } from 'react';
import { Space, Typography } from 'antd';
import type { TrendPoint, TrendViewMode } from '../../types';

interface TrendChartProps {
  data: TrendPoint[];
  viewMode: TrendViewMode;
}

interface ChartSeries {
  key: string;
  label: string;
  color: string;
  values: number[];
}

const TrendChart = ({ data, viewMode }: TrendChartProps) => {
  const series = useMemo<ChartSeries[]>(() => {
    if (!data.length) {
      return [];
    }

    const result: ChartSeries[] = [];
    if (viewMode === 'value' || viewMode === 'both') {
      result.push(
        {
          key: 'revenue',
          label: 'Fatturato',
          color: '#7c3aed',
          values: data.map((point) => point.revenue),
        },
        {
          key: 'movingAvg3',
          label: 'Media mobile (3)',
          color: '#6366f1',
          values: data.map((point) => point.movingAvg3),
        },
      );
    }
    if (viewMode === 'deltaPct' || viewMode === 'both') {
      result.push({
        key: 'deltaPct',
        label: 'Var %',
        color: '#22c55e',
        values: data.map((point) => point.deltaPct * 100),
      });
    }
    return result;
  }, [data, viewMode]);

  const extent = useMemo(() => {
    if (!series.length) {
      return { min: 0, max: 1 };
    }
    const values = series.flatMap((serie) => serie.values);
    const min = Math.min(...values);
    const max = Math.max(...values);
    if (min === max) {
      return { min: min - 1, max: max + 1 };
    }
    return { min, max };
  }, [series]);

  if (!data.length) {
    return <Typography.Text type="secondary">Nessun dato disponibile</Typography.Text>;
  }

  return (
    <div style={{ width: '100%' }}>
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        style={{ width: '100%', height: 240 }}
      >
        <defs>
          <pattern id="trend-grid" width="10" height="10" patternUnits="userSpaceOnUse">
            <path d="M 10 0 L 0 0 0 10" fill="none" stroke="#e5e7eb" strokeWidth={0.5} />
          </pattern>
        </defs>
        <rect x={0} y={0} width={100} height={100} fill="url(#trend-grid)" />
        {series.map((serie) => {
          const points = data.map((_, index) => {
            const x = (index / Math.max(data.length - 1, 1)) * 100;
            const value = serie.values[index];
            const normalized = (value - extent.min) / (extent.max - extent.min || 1);
            const y = 90 - normalized * 70;
            return `${x},${y}`;
          });
          return (
            <polyline
              key={serie.key}
              points={points.join(' ')}
              fill="none"
              stroke={serie.color}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          );
        })}
      </svg>
      <Space style={{ justifyContent: 'space-between', width: '100%', marginTop: 8 }}>
        <Typography.Text type="secondary">{data[0]?.date}</Typography.Text>
        <Typography.Text type="secondary">{data[data.length - 1]?.date}</Typography.Text>
      </Space>
      <Space wrap size="small" style={{ marginTop: 12 }}>
        {series.map((serie) => (
          <Space key={serie.key} size={4}>
            <span
              style={{
                width: 10,
                height: 10,
                display: 'inline-block',
                borderRadius: 2,
                background: serie.color,
              }}
            />
            <Typography.Text type="secondary">{serie.label}</Typography.Text>
          </Space>
        ))}
      </Space>
    </div>
  );
};

export default TrendChart;
