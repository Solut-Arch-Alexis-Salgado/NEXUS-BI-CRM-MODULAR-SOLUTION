import { useMemo } from 'react';
import { Typography } from 'antd';
import type { CohortRetentionRow } from '../../types';

interface CohortHeatmapProps {
  data: CohortRetentionRow[];
  selected?: { cohort: string; periodIndex: number } | null;
  onSelect?: (cohort: string, periodIndex: number) => void;
}

const CohortHeatmap = ({ data, selected, onSelect }: CohortHeatmapProps) => {
  const maxValue = useMemo(() => {
    const flat = data.flatMap((row) => row.periods);
    return flat.length ? Math.max(...flat) : 1;
  }, [data]);

  if (!data.length) {
    return <Typography.Text type="secondary">Nessun dato cohort disponibile</Typography.Text>;
  }

  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            <th style={{ textAlign: 'left', padding: '4px 8px', fontWeight: 500 }}>Cohort</th>
            {Array.from({ length: data[0]?.periods.length ?? 0 }, (_, index) => (
              <th key={index} style={{ textAlign: 'center', padding: '4px 6px', fontWeight: 500 }}>
                P{index + 1}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((row) => (
            <tr key={row.cohort}>
              <td style={{ padding: '4px 8px', fontWeight: 500 }}>{row.cohort}</td>
              {row.periods.map((value, index) => {
                const intensity = value / (maxValue || 1);
                const background = `rgba(59, 130, 246, ${(0.15 + intensity * 0.7).toFixed(2)})`;
                const isSelected =
                  selected?.cohort === row.cohort && selected?.periodIndex === index;
                return (
                  <td
                    key={index}
                    style={{
                      padding: '6px 4px',
                      textAlign: 'center',
                      background,
                      color: intensity > 0.6 ? '#fff' : '#111827',
                      borderRadius: 6,
                      cursor: onSelect ? 'pointer' : 'default',
                      boxShadow: isSelected ? '0 0 0 2px rgba(37, 99, 235, 0.8)' : undefined,
                    }}
                    title={`Retention ${(value * 100).toFixed(1)}%`}
                    onClick={() => onSelect?.(row.cohort, index)}
                  >
                    <Typography.Text style={{ color: 'inherit', fontSize: 12 }}>
                      {(value * 100).toFixed(0)}%
                    </Typography.Text>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default CohortHeatmap;
