import { useCallback, useEffect, useMemo, useState } from 'react';
import { Card, Space, Typography } from 'antd';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import type { RfmMixSegment } from '../../types';

interface RfmMixProps {
  data: RfmMixSegment[];
  loading?: boolean;
}

const COLORS = ['#6366f1', '#ec4899', '#22c55e', '#f97316', '#0ea5e9', '#a855f7'];

const formatPercent = (value: number) => `${(value * 100).toFixed(1)}%`;
const formatDelta = (value: number) => `${value >= 0 ? '+' : ''}${(value * 100).toFixed(1)}pp`;

const RfmMix = ({ data, loading }: RfmMixProps) => {
  const [activeIndex, setActiveIndex] = useState<number | null>(data.length ? 0 : null);

  useEffect(() => {
    if (!data.length) {
      setActiveIndex(null);
      return;
    }
    setActiveIndex((current) => {
      if (current === null || current >= data.length) {
        return 0;
      }
      return current;
    });
  }, [data]);

  const totalPct = useMemo(() => data.reduce((sum, item) => sum + item.pct, 0), [data]);

  const handleSliceEnter = useCallback((_: unknown, index: number) => {
    setActiveIndex(index);
  }, []);

  const handleSliceLeave = useCallback(() => {
    setActiveIndex(null);
  }, []);

  const resolvedActiveIndex = activeIndex ?? (data.length ? 0 : -1);

  return (
    <Card title="Mix RFM" loading={loading}>
      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        <Typography.Text type="secondary">
          Distribuzione dei cluster RFM con variazione percentuale rispetto al periodo precedente.
        </Typography.Text>
        {data.length === 0 ? (
          <Space
            align="center"
            style={{ width: '100%', height: 384, justifyContent: 'center' }}
          >
            <Typography.Text type="secondary">Nessun segmento disponibile</Typography.Text>
          </Space>
        ) : (
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 24,
              width: '100%',
              minHeight: 384,
            }}
          >
            <div style={{ flex: '1 1 320px', minWidth: 280, height: 384, position: 'relative' }}>
              <ResponsiveContainer>
                <PieChart>
                  <Pie
                    data={data}
                    dataKey="pct"
                    nameKey="label"
                    innerRadius="55%"
                    outerRadius="80%"
                    activeIndex={resolvedActiveIndex}
                    activeOuterRadius="92%"
                    onMouseEnter={handleSliceEnter}
                    onMouseLeave={handleSliceLeave}
                  >
                    {data.map((entry, index) => (
                      <Cell
                        key={entry.code}
                        fill={COLORS[index % COLORS.length]}
                        stroke="#ffffff"
                        strokeWidth={resolvedActiveIndex === index ? 3 : 1}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: number | string, _name?: string, payload?: { payload?: RfmMixSegment }) => {
                      const numeric = typeof value === 'number' ? value : Number(value);
                      const segment = payload?.payload;
                      return [formatPercent(numeric), segment?.label ?? ''];
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div
                style={{
                  position: 'absolute',
                  top: '50%',
                  left: '50%',
                  transform: 'translate(-50%, -50%)',
                  textAlign: 'center',
                  pointerEvents: 'none',
                }}
              >
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  Copertura
                </Typography.Text>
                <Typography.Text strong style={{ fontSize: 18 }}>
                  {formatPercent(Math.min(totalPct || 0, 1))}
                </Typography.Text>
              </div>
            </div>
            <Space direction="vertical" size={12} style={{ flex: '1 1 220px', minWidth: 240 }}>
              {data.map((segment, index) => {
                const isActive = resolvedActiveIndex === index;
                return (
                  <div
                    key={segment.code}
                    onMouseEnter={() => setActiveIndex(index)}
                    onMouseLeave={handleSliceLeave}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      padding: '10px 12px',
                      borderRadius: 12,
                      cursor: 'pointer',
                      background: isActive ? 'rgba(99, 102, 241, 0.08)' : 'transparent',
                    }}
                  >
                    <Space size={10}>
                      <span
                        style={{
                          width: 12,
                          height: 12,
                          borderRadius: 3,
                          background: COLORS[index % COLORS.length],
                          display: 'inline-block',
                        }}
                      />
                      <div>
                        <Typography.Text strong>{segment.label}</Typography.Text>
                        <div>
                          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                            {segment.code}
                          </Typography.Text>
                        </div>
                      </div>
                    </Space>
                    <Space size={12} wrap={false}>
                      <Typography.Text strong style={{ minWidth: 64, textAlign: 'right' }}>
                        {formatPercent(segment.pct)}
                      </Typography.Text>
                      <Typography.Text type={segment.deltaPct >= 0 ? 'success' : 'danger'}>
                        {formatDelta(segment.deltaPct)}
                      </Typography.Text>
                    </Space>
                  </div>
                );
              })}
            </Space>
          </div>
        )}
      </Space>
    </Card>
  );
};

export default RfmMix;
