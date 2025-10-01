import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Card, Space, Typography } from 'antd';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import type { RfmMixSegment } from '../../types';
import { formatCurrencyIt } from '../../lib/format';

interface RfmMixProps {
  data: RfmMixSegment[];
  loading?: boolean;
}

const COLORS = ['#6366f1', '#ec4899', '#22c55e', '#f97316', '#0ea5e9', '#a855f7'];

const formatPercent = (value: number) => `${(value * 100).toFixed(1)}%`;
const formatDelta = (value: number) => `${value >= 0 ? '+' : ''}${(value * 100).toFixed(1)}pp`;

const RfmMix = ({ data, loading }: RfmMixProps) => {
  const [activeIndex, setActiveIndex] = useState<number | null>(data.length ? 0 : null);
  const [activeSegment, setActiveSegment] = useState<RfmMixSegment | null>(data[0] ?? null);
  const hoverTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearHoverTimeout = useCallback(() => {
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
      hoverTimeoutRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!data.length) {
      setActiveIndex(null);
      setActiveSegment(null);
      return;
    }
    setActiveIndex((current) => {
      const nextIndex = current === null || current >= data.length ? 0 : current;
      setActiveSegment(data[nextIndex] ?? null);
      return nextIndex;
    });
    return () => {
      clearHoverTimeout();
    };
  }, [clearHoverTimeout, data]);

  const totalRevenue = useMemo(() => {
    const provided = data.find((segment) => typeof segment.totalRevenue === 'number')?.totalRevenue;
    if (typeof provided === 'number') {
      return provided;
    }
    return 0;
  }, [data]);

  const scheduleActiveChange = useCallback(
    (index: number | null) => {
      clearHoverTimeout();
      hoverTimeoutRef.current = setTimeout(() => {
        setActiveIndex(index);
        setActiveSegment(index !== null ? data[index] ?? null : null);
      }, 80);
    },
    [clearHoverTimeout, data],
  );

  const handleSliceEnter = useCallback((_: unknown, index: number) => {
    scheduleActiveChange(index);
  }, [scheduleActiveChange]);

  const handleSliceLeave = useCallback(() => {
    scheduleActiveChange(null);
  }, [scheduleActiveChange]);

  const resolvedActiveIndex = activeIndex ?? -1;
  const displaySegment = activeSegment ?? data[0] ?? null;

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
            <div style={{ flex: '1 1 360px', minWidth: 320, height: 384, position: 'relative' }}>
              <ResponsiveContainer>
                <PieChart>
                  <Pie
                    data={data}
                    dataKey="pct"
                    nameKey="label"
                    innerRadius="62%"
                    outerRadius="92%"
                    activeIndex={resolvedActiveIndex}
                    activeOuterRadius="96%"
                    onMouseEnter={handleSliceEnter}
                    onMouseLeave={handleSliceLeave}
                  >
                    {data.map((entry, index) => (
                      <Cell
                        key={entry.code}
                        fill={COLORS[index % COLORS.length]}
                        stroke={resolvedActiveIndex === index ? '#0f172a' : '#ffffff'}
                        strokeWidth={resolvedActiveIndex === index ? 4 : 1}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: number | string, _name?: string, payload?: { payload?: RfmMixSegment }) => {
                      const numeric = typeof value === 'number' ? value : Number(value);
                      const segment = payload?.payload;
                      const label = segment?.label ?? '';
                      const percentLabel = formatPercent(numeric);
                      const deltaLabel = segment ? formatDelta(segment.deltaPct) : '';
                      return [
                        (
                          <Space direction="vertical" size={2}>
                            <Typography.Text strong style={{ color: '#fff' }}>
                              {label}
                            </Typography.Text>
                            <span>{percentLabel}</span>
                            <span style={{ color: segment?.deltaPct && segment.deltaPct >= 0 ? '#bbf7d0' : '#fecaca' }}>
                              {deltaLabel}
                            </span>
                          </Space>
                        ),
                        null,
                      ];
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
                  Totale periodo
                </Typography.Text>
                <Typography.Text strong style={{ fontSize: 20 }}>
                  {formatCurrencyIt(totalRevenue)}
                </Typography.Text>
                {displaySegment && (
                  <Space direction="vertical" size={0} style={{ marginTop: 6 }}>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      {displaySegment.label}
                    </Typography.Text>
                    <Typography.Text
                      style={{
                        fontSize: 12,
                        color: displaySegment.deltaPct >= 0 ? '#16a34a' : '#dc2626',
                      }}
                    >
                      {formatPercent(displaySegment.pct)} · {formatDelta(displaySegment.deltaPct)}
                    </Typography.Text>
                  </Space>
                )}
              </div>
            </div>
            <Space direction="vertical" size={12} style={{ flex: '1 1 220px', minWidth: 240 }}>
              {data.map((segment, index) => {
                const isActive = resolvedActiveIndex === index;
                const segmentValue =
                  typeof segment.totalRevenue === 'number'
                    ? segment.totalRevenue * segment.pct
                    : undefined;
                return (
                  <div
                    key={segment.code}
                    onMouseEnter={() => scheduleActiveChange(index)}
                    onMouseLeave={handleSliceLeave}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      padding: '12px 14px',
                      borderRadius: 12,
                      cursor: 'pointer',
                      background: isActive ? 'rgba(15, 23, 42, 0.06)' : 'transparent',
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
                        {segmentValue !== undefined && (
                          <Typography.Text type="secondary" style={{ minWidth: 72, textAlign: 'right' }}>
                            {formatCurrencyIt(segmentValue)}
                          </Typography.Text>
                        )}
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
