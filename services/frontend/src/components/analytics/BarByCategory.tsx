import { useMemo, useState } from 'react';
import { Card, Radio, Space, Typography } from 'antd';
import type { CategoryMixRow, TerritoryFilter } from '../../types';

type BarMode = 'value' | 'delta';

interface BarByCategoryProps {
  data: CategoryMixRow[];
  loading?: boolean;
  territory: TerritoryFilter;
}

interface AggregatedCategory {
  category: string;
  totalValue: number;
  totalDeltaAbs: number;
  weightedDeltaPct: number;
  share: number;
  topTerritory: string;
}

const BarByCategory = ({ data, loading, territory }: BarByCategoryProps) => {
  const [mode, setMode] = useState<BarMode>('value');

  const categories = useMemo<AggregatedCategory[]>(() => {
    if (!data.length) {
      return [];
    }
    const totals = data.reduce((sum, row) => sum + row.value, 0);
    const map = new Map<string, { value: number; deltaAbs: number; weightedDelta: number; entries: CategoryMixRow[] }>();
    data.forEach((row) => {
      if (!map.has(row.category)) {
        map.set(row.category, { value: 0, deltaAbs: 0, weightedDelta: 0, entries: [] });
      }
      const bucket = map.get(row.category)!;
      bucket.value += row.value;
      bucket.deltaAbs += row.deltaAbs;
      bucket.weightedDelta += row.deltaPct * row.value;
      bucket.entries.push(row);
    });
    return Array.from(map.entries())
      .map(([category, bucket]) => {
        const top = bucket.entries.reduce((acc, entry) => (entry.value > acc.value ? entry : acc), bucket.entries[0]);
        const share = totals > 0 ? bucket.value / totals : 0;
        const weightedDeltaPct = bucket.value > 0 ? bucket.weightedDelta / bucket.value : 0;
        return {
          category,
          totalValue: bucket.value,
          totalDeltaAbs: bucket.deltaAbs,
          weightedDeltaPct,
          share,
          topTerritory: top.territory,
        } satisfies AggregatedCategory;
      })
      .sort((a, b) => b.totalValue - a.totalValue);
  }, [data]);

  const maxValue = useMemo(() => (categories.length ? Math.max(...categories.map((row) => row.totalValue)) : 1), [
    categories,
  ]);
  const maxDelta = useMemo(
    () =>
      categories.length
        ? Math.max(...categories.map((row) => Math.abs(row.weightedDeltaPct)), 0.01)
        : 0.01,
    [categories],
  );

  const territoryLabel = territory === 'ALL' ? 'tutti i territori' : `territorio ${territory}`;

  return (
    <Card
      title="Mix categorie"
      loading={loading}
      extra={
        <Radio.Group value={mode} onChange={(event) => setMode(event.target.value as BarMode)} size="small">
          <Radio.Button value="value">Fatturato</Radio.Button>
          <Radio.Button value="delta">Var % YoY</Radio.Button>
        </Radio.Group>
      }
    >
      <Space direction="vertical" size={12} style={{ width: '100%' }}>
        <Typography.Text type="secondary">
          Distribuzione categorie per {territoryLabel}. Seleziona la vista per confrontare i valori o la variazione YoY.
        </Typography.Text>
        {!categories.length ? (
          <Typography.Text type="secondary">Nessun dato disponibile</Typography.Text>
        ) : (
          categories.map((row) => {
            const width =
              mode === 'value'
                ? (row.totalValue / maxValue) * 100
                : (Math.abs(row.weightedDeltaPct) / maxDelta) * 100;
            const trendValue = mode === 'value' ? row.share * 100 : row.weightedDeltaPct * 100;
            const trendLabel = mode === 'value'
              ? `${(row.share * 100).toFixed(1)}% share`
              : `${trendValue >= 0 ? '+' : ''}${trendValue.toFixed(1)}%`;
            return (
              <div key={row.category} style={{ width: '100%' }}>
                <Space style={{ width: '100%', justifyContent: 'space-between' }}>
                  <Typography.Text strong>{row.category}</Typography.Text>
                  <Typography.Text type={trendValue >= 0 || mode === 'value' ? 'secondary' : 'danger'}>
                    {trendLabel}
                  </Typography.Text>
                </Space>
                <div
                  style={{
                    width: '100%',
                    background: '#eef2ff',
                    borderRadius: 6,
                    height: 16,
                    marginTop: 6,
                  }}
                >
                  <div
                    style={{
                      width: `${Math.min(100, Math.max(width, 2))}%`,
                      height: '100%',
                      borderRadius: 6,
                      background: mode === 'value' ? '#4f46e5' : trendValue >= 0 ? '#22c55e' : '#ef4444',
                      transition: 'width 0.3s ease',
                    }}
                    title={
                      mode === 'value'
                        ? `€${row.totalValue.toLocaleString('it-IT')} (${row.topTerritory})`
                        : `${trendLabel} (${row.topTerritory})`
                    }
                  />
                </div>
              </div>
            );
          })
        )}
      </Space>
    </Card>
  );
};

export default BarByCategory;
