import { useMemo } from 'react';
import { Card, Space, Typography } from 'antd';
import type { RfmMixSegment } from '../../types';

interface PieMixRfmProps {
  data: RfmMixSegment[];
  loading?: boolean;
}

const COLORS = ['#6366f1', '#ec4899', '#22c55e', '#f97316', '#0ea5e9', '#a855f7'];

const PieMixRfm = ({ data, loading }: PieMixRfmProps) => {
  const total = useMemo(() => data.reduce((sum, row) => sum + row.value, 0), [data]);
  const gradient = useMemo(() => {
    if (!data.length) {
      return '#e5e7eb';
    }
    let cursor = 0;
    const stops = data
      .map((row, index) => {
        const share = row.share || (total > 0 ? row.value / total : 0);
        const start = cursor * 360;
        cursor += share;
        const end = cursor * 360;
        return `${COLORS[index % COLORS.length]} ${start.toFixed(2)}deg ${end.toFixed(2)}deg`;
      })
      .join(', ');
    return `conic-gradient(${stops})`;
  }, [data, total]);

  return (
    <Card title="Mix RFM" loading={loading}>
      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        <div
          style={{
            width: '100%',
            display: 'flex',
            justifyContent: 'center',
          }}
        >
          <div
            style={{
              width: 180,
              height: 180,
              borderRadius: '50%',
              background: gradient,
              position: 'relative',
            }}
          >
            <div
              style={{
                position: 'absolute',
                inset: 28,
                background: '#fff',
                borderRadius: '50%',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
              }}
            >
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                Valore totale
              </Typography.Text>
              <Typography.Text strong style={{ fontSize: 16 }}>
                €{total.toLocaleString('it-IT', { maximumFractionDigits: 0 })}
              </Typography.Text>
            </div>
          </div>
        </div>
        <Space direction="vertical" size={8} style={{ width: '100%' }}>
          {data.length === 0 ? (
            <Typography.Text type="secondary">Nessun segmento disponibile</Typography.Text>
          ) : (
            data.map((segment, index) => (
              <Space key={segment.segment} style={{ width: '100%', justifyContent: 'space-between' }}>
                <Space>
                  <span
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: 2,
                      background: COLORS[index % COLORS.length],
                    }}
                  />
                  <Typography.Text>{segment.segment}</Typography.Text>
                </Space>
                <Space>
                  <Typography.Text strong>
                    {(segment.share * 100).toFixed(1)}%
                  </Typography.Text>
                  {segment.trend !== undefined && (
                    <Typography.Text type={segment.trend >= 0 ? 'success' : 'danger'}>
                      {segment.trend >= 0 ? '+' : ''}
                      {(segment.trend * 100).toFixed(1)}%
                    </Typography.Text>
                  )}
                </Space>
              </Space>
            ))
          )}
        </Space>
      </Space>
    </Card>
  );
};

export default PieMixRfm;
