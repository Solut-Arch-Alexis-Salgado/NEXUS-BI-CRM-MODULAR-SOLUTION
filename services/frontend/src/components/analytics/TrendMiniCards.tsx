import { useMemo } from 'react';
import { ArrowDownOutlined, ArrowUpOutlined, SwapOutlined } from '@ant-design/icons';
import { Card, Space, Typography } from 'antd';
import type { TrendPoint } from '../../types';

interface TrendMiniCardsProps {
  data: TrendPoint[];
  loading?: boolean;
}

type TrendLevel =
  | 'strongPositive'
  | 'mediumPositive'
  | 'flat'
  | 'mediumNegative'
  | 'strongNegative';

interface TrendStrength {
  level: TrendLevel;
  score: number;
}

const formatPercentage = (value: number | null) => {
  if (value === null) {
    return '—';
  }
  const percentage = value * 100;
  const formatted = percentage.toLocaleString('it-IT', { maximumFractionDigits: 1 });
  return `${percentage >= 0 ? '+' : ''}${formatted}%`;
};

const formatCurrency = (value: number | null) => {
  if (value === null) {
    return '—';
  }
  return `€${value.toLocaleString('it-IT', { maximumFractionDigits: 0 })}`;
};

const computeTrendStrength = (points: TrendPoint[]): TrendStrength => {
  const window = points.slice(-6);
  if (window.length < 2) {
    return { level: 'flat', score: 0 };
  }
  const xs = window.map((_, index) => index + 1);
  const ys = window.map((point) => point.revenue);
  const n = xs.length;
  const meanX = xs.reduce((sum, value) => sum + value, 0) / n;
  const meanY = ys.reduce((sum, value) => sum + value, 0) / n;
  const numerator = xs.reduce((acc, value, index) => acc + (value - meanX) * (ys[index] - meanY), 0);
  const denominator = xs.reduce((acc, value) => acc + Math.pow(value - meanX, 2), 0) || 1;
  const slope = numerator / denominator;
  const intercept = meanY - slope * meanX;
  const ssTot = ys.reduce((acc, value) => acc + Math.pow(value - meanY, 2), 0);
  const ssRes = ys.reduce((acc, value, index) => {
    const predicted = slope * xs[index] + intercept;
    return acc + Math.pow(value - predicted, 2);
  }, 0);
  const determination = ssTot === 0 ? 1 : 1 - ssRes / ssTot;
  const normalizedSlope = meanY === 0 ? 0 : slope / meanY;
  const rawScore = normalizedSlope * determination * 100;
  const score = Number.isFinite(rawScore) ? rawScore : 0;

  let level: TrendLevel = 'flat';
  if (score >= 6) level = 'strongPositive';
  else if (score >= 2) level = 'mediumPositive';
  else if (score <= -6) level = 'strongNegative';
  else if (score <= -2) level = 'mediumNegative';

  return { level, score };
};

const levelConfig: Record<TrendLevel, { label: string; badgeClass: string; arrowColor: string }> = {
  strongPositive: {
    label: 'Forte crescita',
    badgeClass: 'bg-emerald-100 text-emerald-700 border border-emerald-200',
    arrowColor: '#10b981',
  },
  mediumPositive: {
    label: 'Crescita moderata',
    badgeClass: 'bg-emerald-50 text-emerald-600 border border-emerald-200',
    arrowColor: '#34d399',
  },
  flat: {
    label: 'Stabile',
    badgeClass: 'bg-gray-100 text-gray-600 border border-gray-200',
    arrowColor: '#94a3b8',
  },
  mediumNegative: {
    label: 'Flessione moderata',
    badgeClass: 'bg-amber-50 text-amber-700 border border-amber-200',
    arrowColor: '#f59e0b',
  },
  strongNegative: {
    label: 'Forte flessione',
    badgeClass: 'bg-rose-100 text-rose-700 border border-rose-200',
    arrowColor: '#f43f5e',
  },
};

const TrendMiniCards = ({ data, loading }: TrendMiniCardsProps) => {
  const lastPoint = data.at(-1) ?? null;
  const previousPoint = data.length > 1 ? data[data.length - 2] : null;

  const variation = lastPoint ? lastPoint.deltaPct : null;
  const movingAverage = lastPoint ? lastPoint.movingAvg3 : null;

  const strength = useMemo(() => computeTrendStrength(data), [data]);
  const config = levelConfig[strength.level];
  const scoreLabel = `${strength.score >= 0 ? '+' : ''}${strength.score.toFixed(1)} pt`;

  const VariationIcon = variation === null
    ? SwapOutlined
    : variation > 0.001
    ? ArrowUpOutlined
    : variation < -0.001
    ? ArrowDownOutlined
    : SwapOutlined;

  const variationColor =
    variation === null
      ? '#94a3b8'
      : variation > 0.001
      ? '#16a34a'
      : variation < -0.001
      ? '#f43f5e'
      : '#94a3b8';

  const referenceDelta =
    lastPoint && previousPoint ? lastPoint.revenue - previousPoint.revenue : null;

  return (
    <Space direction="vertical" size={12} style={{ width: '100%' }}>
      <Card size="small" loading={loading} bodyStyle={{ padding: 12 }}>
        <Space direction="vertical" size={6} style={{ width: '100%' }}>
          <Typography.Text type="secondary">Var % ultimo periodo</Typography.Text>
          <Space size={8} align="center">
            <Typography.Text strong style={{ fontSize: 20 }}>
              {formatPercentage(variation)}
            </Typography.Text>
            <VariationIcon style={{ color: variationColor, fontSize: 18 }} />
          </Space>
          {referenceDelta !== null && (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              Var €: {referenceDelta >= 0 ? '+' : ''}
              {Math.round(referenceDelta).toLocaleString('it-IT')}
            </Typography.Text>
          )}
        </Space>
      </Card>
      <Card size="small" loading={loading} bodyStyle={{ padding: 12 }}>
        <Space direction="vertical" size={6} style={{ width: '100%' }}>
          <Typography.Text type="secondary">Media mobile (3)</Typography.Text>
          <Typography.Text strong style={{ fontSize: 20 }}>
            {formatCurrency(movingAverage)}
          </Typography.Text>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            Basata sugli ultimi tre periodi
          </Typography.Text>
        </Space>
      </Card>
      <Card size="small" loading={loading} bodyStyle={{ padding: 12 }}>
        <Space direction="vertical" size={8} style={{ width: '100%' }}>
          <Typography.Text type="secondary">Forza trend</Typography.Text>
          <Space size={12} align="center">
            <span className={`inline-flex items-center rounded-md px-2 py-1 text-xs font-medium ${config.badgeClass}`}>
              {config.label}
            </span>
            <Space size={6} align="center">
              {strength.level === 'flat' ? (
                <SwapOutlined style={{ color: config.arrowColor, fontSize: 18 }} />
              ) : strength.level === 'strongNegative' || strength.level === 'mediumNegative' ? (
                <ArrowDownOutlined style={{ color: config.arrowColor, fontSize: 18 }} />
              ) : (
                <ArrowUpOutlined style={{ color: config.arrowColor, fontSize: 18 }} />
              )}
              <Typography.Text strong style={{ fontSize: 18 }}>{scoreLabel}</Typography.Text>
            </Space>
          </Space>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            Calcolata su regressione lineare degli ultimi 6 periodi
          </Typography.Text>
        </Space>
      </Card>
    </Space>
  );
};

export default TrendMiniCards;
