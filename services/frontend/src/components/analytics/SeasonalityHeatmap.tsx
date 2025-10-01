import { useMemo } from 'react';
import { Typography } from 'antd';
import type { SeasonalityEntry } from '../../types';

interface SeasonalityHeatmapProps {
  data: SeasonalityEntry[];
}

const MONTH_LABELS = ['Gen', 'Feb', 'Mar', 'Apr', 'Mag', 'Giu', 'Lug', 'Ago', 'Set', 'Ott', 'Nov', 'Dic'];

const SeasonalityHeatmap = ({ data }: SeasonalityHeatmapProps) => {
  const { years, byYear, minCoef, maxCoef } = useMemo(() => {
    const yearSet = new Set<number>();
    const mapping = new Map<number, Map<number, SeasonalityEntry>>();
    let min = Number.POSITIVE_INFINITY;
    let max = Number.NEGATIVE_INFINITY;

    data.forEach((entry) => {
      yearSet.add(entry.year);
      if (!mapping.has(entry.year)) {
        mapping.set(entry.year, new Map());
      }
      mapping.get(entry.year)!.set(entry.month, entry);
      min = Math.min(min, entry.coef);
      max = Math.max(max, entry.coef);
    });

    const sortedYears = Array.from(yearSet).sort((a, b) => a - b);
    return { years: sortedYears, byYear: mapping, minCoef: min, maxCoef: max };
  }, [data]);

  if (!data.length) {
    return <Typography.Text type="secondary">Nessun dato di stagionalità</Typography.Text>;
  }

  const coefRange = maxCoef - minCoef || 1;

  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            <th style={{ textAlign: 'left', padding: '4px 8px', fontWeight: 500 }}>Anno</th>
            {MONTH_LABELS.map((label) => (
              <th key={label} style={{ textAlign: 'center', padding: '4px 6px', fontWeight: 500 }}>
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {years.map((year) => {
            const row = byYear.get(year) ?? new Map();
            return (
              <tr key={year}>
                <td style={{ padding: '4px 8px', fontWeight: 500 }}>{year}</td>
                {MONTH_LABELS.map((_, monthIndex) => {
                  const month = monthIndex + 1;
                  const entry = row.get(month);
                  if (!entry) {
                    return <td key={month} style={{ padding: '6px' }}>—</td>;
                  }
                  const normalized = (entry.coef - minCoef) / coefRange;
                  const alpha = 0.15 + normalized * 0.6;
                  const background = `rgba(99, 102, 241, ${alpha.toFixed(2)})`;
                  return (
                    <td
                      key={month}
                      style={{
                        padding: '6px 4px',
                        textAlign: 'center',
                        background,
                        color: normalized > 0.65 ? '#fff' : '#111827',
                        borderRadius: 4,
                      }}
                      title={`Valore: €${entry.value.toLocaleString('it-IT')}`}
                    >
                      <Typography.Text style={{ color: 'inherit', fontSize: 12 }}>
                        {entry.coef.toFixed(2)}
                      </Typography.Text>
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

export default SeasonalityHeatmap;
