import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent } from 'react';
import { Card, Space, Typography } from 'antd';
import type { SeasonalityEntry, TerritoryFilter } from '../../types';
import SeasonalityHeatmap from './SeasonalityHeatmap';
import SeasonalityTable from './SeasonalityTable';

interface SeasonalityPanelProps {
  data: SeasonalityEntry[];
  loading?: boolean;
  territory: TerritoryFilter;
}

interface SeasonalityPoint {
  key: string;
  label: string;
  value: number;
}

const formatCurrency = (value: number) =>
  `€${value.toLocaleString('it-IT', { maximumFractionDigits: 0 })}`;

const SeasonalityLineChart = ({ points }: { points: SeasonalityPoint[] }) => {
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const hoverTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearHoverTimeout = useCallback(() => {
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
      hoverTimeoutRef.current = null;
    }
  }, []);

  useEffect(() => () => clearHoverTimeout(), [clearHoverTimeout]);

  const extent = useMemo(() => {
    if (!points.length) {
      return { min: 0, max: 1 };
    }
    const values = points.map((point) => point.value);
    const min = Math.min(...values);
    const max = Math.max(...values);
    if (min === max) {
      return { min: min - 1, max: max + 1 };
    }
    return { min, max };
  }, [points]);

  if (!points.length) {
    return (
      <Space
        align="center"
        style={{ width: '100%', height: '100%', justifyContent: 'center' }}
      >
        <Typography.Text type="secondary">Nessun dato di stagionalità</Typography.Text>
      </Space>
    );
  }

  const yRange = extent.max - extent.min || 1;

  const polylinePoints = points
    .map((point, index) => {
      const x = (index / Math.max(points.length - 1, 1)) * 100;
      const normalized = (point.value - extent.min) / yRange;
      const y = 85 - normalized * 60;
      return `${x},${y}`;
    })
    .join(' ');

  const handleMouseMove = (event: ReactMouseEvent<SVGSVGElement>) => {
    if (points.length <= 1) {
      return;
    }
    const bounds = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - bounds.left) / bounds.width;
    const clamped = Math.max(0, Math.min(1, ratio));
    const index = Math.round(clamped * (points.length - 1));
    clearHoverTimeout();
    hoverTimeoutRef.current = setTimeout(() => setHoverIndex(index), 80);
  };

  const handleMouseLeave = () => {
    clearHoverTimeout();
    hoverTimeoutRef.current = setTimeout(() => setHoverIndex(null), 80);
  };

  const activeIndex = hoverIndex ?? points.length - 1;
  const activePoint = points[activeIndex];
  const activeX = (activeIndex / Math.max(points.length - 1, 1)) * 100;
  const activeNormalized = (activePoint.value - extent.min) / yRange;
  const activeY = 85 - activeNormalized * 60;

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        style={{ width: '100%', height: '100%' }}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
      >
        <defs>
          <pattern id="seasonality-grid" width="10" height="10" patternUnits="userSpaceOnUse">
            <path d="M 10 0 L 0 0 0 10" fill="none" stroke="#e5e7eb" strokeWidth={0.4} />
          </pattern>
        </defs>
        <rect x={0} y={0} width={100} height={100} fill="url(#seasonality-grid)" />
        <polyline
          points={polylinePoints}
          fill="none"
          stroke="#6366f1"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <line
          x1={activeX}
          x2={activeX}
          y1={20}
          y2={90}
          stroke="rgba(79, 70, 229, 0.3)"
          strokeDasharray="4 3"
        />
        <circle cx={activeX} cy={activeY} r={2.5} fill="#6366f1" stroke="#fff" strokeWidth={1} />
      </svg>
      <div
        style={{
          position: 'absolute',
          left: `${activeX}%`,
          top: `${activeY}%`,
          transform: 'translate(-50%, -120%)',
          background: 'rgba(15, 23, 42, 0.92)',
          color: '#fff',
          padding: '6px 8px',
          borderRadius: 8,
          fontSize: 12,
          pointerEvents: 'none',
          whiteSpace: 'nowrap',
          boxShadow: '0 8px 20px rgba(15, 23, 42, 0.25)',
        }}
      >
        <div style={{ opacity: 0.8 }}>{activePoint.label}</div>
        <div style={{ fontWeight: 600 }}>{formatCurrency(activePoint.value)}</div>
      </div>
    </div>
  );
};

const SeasonalityPanel = ({ data, loading, territory }: SeasonalityPanelProps) => {
  const territoryLabel = territory === 'ALL' ? 'tutti i territori' : `territorio ${territory}`;

  const points = useMemo<SeasonalityPoint[]>(() => {
    return [...data]
      .sort((a, b) => (a.year === b.year ? a.month - b.month : a.year - b.year))
      .map((entry) => {
        const month = entry.month.toString().padStart(2, '0');
        return {
          key: `${entry.year}-${month}`,
          label: `${month}/${entry.year}`,
          value: entry.value,
        };
      });
  }, [data]);

  return (
    <Card title="Stagionalità" loading={loading}>
      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        <Typography.Text type="secondary">
          Coefficienti, ricavo medio e stabilità per {territoryLabel}.
        </Typography.Text>
        <div style={{ width: '100%', height: 220 }}>
          <SeasonalityLineChart points={points} />
        </div>
        <SeasonalityHeatmap data={data} />
        <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
          <Typography.Text strong>Stabilità (σ)</Typography.Text> rappresenta la deviazione
          standard del fatturato mensile e misura quanto siano consistenti i risultati rispetto
          al valore medio.
        </Typography.Paragraph>
        <SeasonalityTable data={data} loading={loading} />
      </Space>
    </Card>
  );
};

export default SeasonalityPanel;
