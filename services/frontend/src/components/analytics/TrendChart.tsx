import { useCallback, useMemo } from 'react';
import type { MouseEvent as ReactMouseEvent } from 'react';
import { Space, Typography } from 'antd';
import type { TrendPoint, TrendViewMode } from '../../types';

interface TrendChartProps {
  data: TrendPoint[];
  viewMode: TrendViewMode;
  activeIndex: number | null;
  onActiveIndexChange?: (index: number | null) => void;
}

interface ChartSeries {
  key: string;
  label: string;
  color: string;
  values: number[];
  formatter: (value: number) => string;
}

const formatCurrency = (value: number) =>
  `€${value.toLocaleString('it-IT', { maximumFractionDigits: 0 })}`;

const formatPercent = (value: number) => `${value.toFixed(1)}%`;

const TrendChart = ({ data, viewMode, activeIndex, onActiveIndexChange }: TrendChartProps) => {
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
          formatter: formatCurrency,
        },
        {
          key: 'movingAvg3',
          label: 'Media mobile (3)',
          color: '#6366f1',
          values: data.map((point) => point.movingAvg3),
          formatter: formatCurrency,
        },
      );
    }
    if (viewMode === 'deltaPct' || viewMode === 'both') {
      result.push({
        key: 'deltaPct',
        label: 'Var %',
        color: '#22c55e',
        values: data.map((point) => point.deltaPct * 100),
        formatter: formatPercent,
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

  const handleMouseMove = useCallback(
    (event: ReactMouseEvent<SVGSVGElement>) => {
      if (!data.length) {
        return;
      }
      const bounds = event.currentTarget.getBoundingClientRect();
      const ratio = (event.clientX - bounds.left) / bounds.width;
      const clamped = Math.max(0, Math.min(1, ratio));
      const index = Math.round(clamped * Math.max(data.length - 1, 0));
      onActiveIndexChange?.(index);
    },
    [data.length, onActiveIndexChange],
  );

  const handleMouseLeave = useCallback(() => {
    onActiveIndexChange?.(null);
  }, [onActiveIndexChange]);

  if (!data.length) {
    return <Typography.Text type="secondary">Nessun dato disponibile</Typography.Text>;
  }

  const resolvedIndex = activeIndex ?? data.length - 1;
  const xPosition = (resolvedIndex / Math.max(data.length - 1, 1)) * 100;

  const projectValue = (value: number) => {
    const normalized = (value - extent.min) / (extent.max - extent.min || 1);
    return 90 - normalized * 70;
  };

  return (
    <div style={{ width: '100%', position: 'relative' }}>
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        style={{ width: '100%', height: 260 }}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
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
            const y = projectValue(serie.values[index]);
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
        <line
          x1={xPosition}
          x2={xPosition}
          y1={20}
          y2={92}
          stroke="rgba(79, 70, 229, 0.35)"
          strokeDasharray="4 3"
        />
        {series.map((serie) => (
          <circle
            key={`${serie.key}-dot`}
            cx={xPosition}
            cy={projectValue(serie.values[resolvedIndex])}
            r={2.6}
            fill={serie.color}
            stroke="#ffffff"
            strokeWidth={1}
          />
        ))}
      </svg>
      <div
        style={{
          position: 'absolute',
          left: `${xPosition}%`,
          top: 16,
          transform: 'translate(-50%, 0)',
          background: 'rgba(15, 23, 42, 0.92)',
          color: '#fff',
          padding: '8px 10px',
          borderRadius: 10,
          fontSize: 12,
          pointerEvents: 'none',
          whiteSpace: 'nowrap',
          boxShadow: '0 8px 24px rgba(15, 23, 42, 0.25)',
        }}
      >
        <div style={{ fontWeight: 600, marginBottom: 4 }}>{data[resolvedIndex]?.date}</div>
        <Space direction="vertical" size={2}>
          {series.map((serie) => (
            <div key={`tooltip-${serie.key}`} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 2,
                  background: serie.color,
                  display: 'inline-block',
                }}
              />
              <span>{serie.label}</span>
              <strong style={{ marginLeft: 'auto' }}>
                {serie.formatter(serie.values[resolvedIndex])}
              </strong>
            </div>
          ))}
        </Space>
      </div>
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
