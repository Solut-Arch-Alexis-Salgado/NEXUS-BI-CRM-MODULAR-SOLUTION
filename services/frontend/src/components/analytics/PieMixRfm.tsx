import { useCallback, useMemo, useState } from 'react';
import { Card, Space, Typography } from 'antd';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts';
import type { RfmMixSegment } from '../../types';

interface PieMixRfmProps {
  data: RfmMixSegment[];
  loading?: boolean;
}

const COLORS = ['#6366f1', '#ec4899', '#22c55e', '#f97316', '#0ea5e9', '#a855f7'];

const formatShare = (value: number, total: number) => {
  if (total <= 0) {
    return '0.0%';
  }
  return `${((value / total) * 100).toFixed(1)}%`;
};

const formatCurrency = (value: number) =>
  `€${value.toLocaleString('it-IT', { maximumFractionDigits: 0 })}`;

const formatCompact = (value: number) => {
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1)}M`;
  }
  if (value >= 1_000) {
    return `${(value / 1_000).toFixed(1)}k`;
  }
  return value.toLocaleString('it-IT', { maximumFractionDigits: 0 });
};

const PieMixRfm = ({ data, loading }: PieMixRfmProps) => {
  const [activeIndex, setActiveIndex] = useState(0);

  const total = useMemo(() => data.reduce((sum, row) => sum + row.value, 0), [data]);

  const handleActivate = useCallback((_: unknown, index: number) => {
    setActiveIndex(index);
  }, []);

  const tooltipFormatter = useCallback(
    (value: number | string, _name: string | undefined, payload?: { payload?: RfmMixSegment }) => {
      const numeric = typeof value === 'number' ? value : Number(value);
      return [`€ ${formatCompact(numeric)}`, payload?.payload?.name ?? ''];
    },
    [],
  );

  return (
    <Card title="Mix RFM" loading={loading}>
      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        <div style={{ width: '100%', height: 240, position: 'relative' }}>
          {data.length === 0 ? (
            <Space
              align="center"
              style={{ width: '100%', height: '100%', justifyContent: 'center' }}
            >
              <Typography.Text type="secondary">Nessun segmento disponibile</Typography.Text>
            </Space>
          ) : (
            <>
              <ResponsiveContainer>
                <PieChart>
                  <Pie
                    data={data}
                    dataKey="value"
                    nameKey="name"
                    innerRadius="60%"
                    outerRadius="90%"
                    activeIndex={activeIndex}
                    activeOuterRadius={105}
                    onMouseEnter={handleActivate}
                    onMouseLeave={() => setActiveIndex(-1)}
                  >
                    {data.map((entry, index) => (
                      <Cell
                        key={entry.name}
                        fill={COLORS[index % COLORS.length]}
                        stroke="#ffffff"
                        strokeWidth={activeIndex === index ? 3 : 1}
                      />
                    ))}
                  </Pie>
                  <Tooltip formatter={tooltipFormatter} />
                </PieChart>
              </ResponsiveContainer>
              <div
                style={{
                  position: 'absolute',
                  inset: '30% 30%',
                  borderRadius: '50%',
                  background: '#ffffff',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 0 0 1px rgba(15, 23, 42, 0.06)',
                  gap: 4,
                }}
              >
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  Valore totale
                </Typography.Text>
                <Typography.Text strong style={{ fontSize: 16 }}>
                  {formatCurrency(total)}
                </Typography.Text>
              </div>
            </>
          )}
        </div>
        {data.length > 0 && (
          <Space direction="vertical" size={12} style={{ width: '100%' }}>
            {data.map((segment, index) => {
              const share = formatShare(segment.value, total);
              const isActive = index === activeIndex || (activeIndex === -1 && index === 0);
              return (
                <Space
                  key={segment.name}
                  style={{
                    width: '100%',
                    justifyContent: 'space-between',
                    background: isActive ? 'rgba(99,102,241,0.08)' : 'transparent',
                    borderRadius: 8,
                    padding: '6px 8px',
                  }}
                  onMouseEnter={() => setActiveIndex(index)}
                  onFocus={() => setActiveIndex(index)}
                >
                  <Space>
                    <span
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: 2,
                        background: COLORS[index % COLORS.length],
                      }}
                    />
                    <Typography.Text strong>{segment.name}</Typography.Text>
                  </Space>
                  <Space size={12}>
                    <Typography.Text strong>{share}</Typography.Text>
                    <Typography.Text type={segment.deltaPct >= 0 ? 'success' : 'danger'}>
                      {segment.deltaPct >= 0 ? '+' : ''}
                      {(segment.deltaPct * 100).toFixed(1)}%
                    </Typography.Text>
                  </Space>
                </Space>
              );
            })}
          </Space>
        )}
      </Space>
    </Card>
  );
};

export default PieMixRfm;
