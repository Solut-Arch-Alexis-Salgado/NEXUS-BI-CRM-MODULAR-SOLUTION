import { useEffect, useMemo, useState } from 'react';
import { Card, Segmented, Space, Typography } from 'antd';
import type { CohortRetentionRow } from '../../types';
import CohortHeatmap from './CohortHeatmap';

interface CohortPanelProps {
  data: CohortRetentionRow[];
  loading?: boolean;
  scope: 'weekly' | 'monthly';
  onScopeChange: (scope: 'weekly' | 'monthly') => void;
}

const formatCurrency = (value: number) =>
  `€${value.toLocaleString('it-IT', { maximumFractionDigits: 0 })}`;

const CohortPanel = ({ data, loading, scope, onScopeChange }: CohortPanelProps) => {
  const [selected, setSelected] = useState<{ cohort: string; periodIndex: number } | null>(null);

  useEffect(() => {
    if (data.length) {
      setSelected({ cohort: data[0]?.cohort ?? '', periodIndex: 0 });
    } else {
      setSelected(null);
    }
  }, [data, scope]);

  const summary = useMemo(() => {
    if (!selected) {
      return { cohort: '—', retention: null, revenue: null, periodLabel: 'P1' };
    }
    const row = data.find((item) => item.cohort === selected.cohort);
    const retention = row?.periods[selected.periodIndex] ?? null;
    const revenue = row?.averageRevenue?.[selected.periodIndex] ?? null;
    return {
      cohort: row?.cohort ?? '—',
      retention,
      revenue,
      periodLabel: `P${selected.periodIndex + 1}`,
    };
  }, [data, selected]);

  const description =
    scope === 'weekly'
      ? 'Evoluzione della retention settimanale su 12 periodi.'
      : 'Evoluzione della retention mensile con analisi su 8 periodi.';

  return (
    <Card title="Cohort retention" loading={loading}>
      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        <Space
          style={{ width: '100%', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}
        >
          <Typography.Text type="secondary">{description}</Typography.Text>
          <Segmented
            value={scope}
            options={[
              { label: 'Settimanale', value: 'weekly' },
              { label: 'Mensile', value: 'monthly' },
            ]}
            onChange={(value) => onScopeChange(value as 'weekly' | 'monthly')}
          />
        </Space>
        <div
          style={{
            width: '100%',
            borderRadius: 12,
            border: '1px solid #e2e8f0',
            background: '#f8fafc',
            padding: 16,
          }}
        >
          <Space direction="vertical" size={4} style={{ width: '100%' }}>
            <Typography.Text type="secondary">
              {summary.cohort === '—'
                ? 'Seleziona una cella per dettagli.'
                : `${summary.cohort} · ${summary.periodLabel} · ${scope === 'weekly' ? 'Settimanale' : 'Mensile'}`}
            </Typography.Text>
            <Space align="center" size={12}>
              <Typography.Text strong style={{ fontSize: 22 }}>
                {summary.retention !== null ? `${(summary.retention * 100).toFixed(1)}%` : '—'}
              </Typography.Text>
              <Typography.Text type="secondary">Retention</Typography.Text>
            </Space>
            <Typography.Text type="secondary">
              Fatturato medio:{' '}
              {summary.revenue !== null ? formatCurrency(summary.revenue) : '—'}
            </Typography.Text>
          </Space>
        </div>
        <CohortHeatmap
          data={data}
          selected={selected}
          onSelect={(cohort, periodIndex) => setSelected({ cohort, periodIndex })}
        />
      </Space>
    </Card>
  );
};

export default CohortPanel;
