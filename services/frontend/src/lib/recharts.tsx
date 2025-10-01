import { Children, createContext, isValidElement, useContext, useMemo, useState } from 'react';
import type { ReactElement, ReactNode } from 'react';

type TooltipFormatter = (
  value: number,
  name?: string,
  payload?: { payload?: any },
) => [ReactNode, ReactNode] | ReactNode;

interface TooltipState {
  visible: boolean;
  x: number;
  y: number;
  value: number;
  name?: string;
  payload?: unknown;
}

interface PieChartContextValue {
  tooltip: TooltipState;
  showTooltip: (state: TooltipState) => void;
  hideTooltip: () => void;
}

const PieChartContext = createContext<PieChartContextValue | null>(null);

const usePieChartContext = () => {
  const context = useContext(PieChartContext);
  if (!context) {
    throw new Error('Pie components must be used within PieChart');
  }
  return context;
};

interface PieChartProps {
  children: ReactNode;
}

export const PieChart = ({ children }: PieChartProps) => {
  const [tooltip, setTooltip] = useState<TooltipState>({
    visible: false,
    x: 0,
    y: 0,
    value: 0,
  });

  const contextValue = useMemo<PieChartContextValue>(
    () => ({
      tooltip,
      showTooltip: (state) => setTooltip({ ...state, visible: true }),
      hideTooltip: () => setTooltip((previous) => ({ ...previous, visible: false })),
    }),
    [tooltip],
  );

  return (
    <PieChartContext.Provider value={contextValue}>
      <div style={{ width: '100%', height: '100%', position: 'relative' }}>{children}</div>
    </PieChartContext.Provider>
  );
};

interface ResponsiveContainerProps {
  children: ReactNode;
}

export const ResponsiveContainer = ({ children }: ResponsiveContainerProps) => (
  <div style={{ width: '100%', height: '100%' }}>{children}</div>
);

interface CellProps {
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
}

export const Cell = ({ children }: CellProps & { children?: ReactNode }) => <>{children}</>;

interface PieProps {
  data: unknown[];
  dataKey: string;
  nameKey?: string;
  innerRadius?: number | string;
  outerRadius?: number | string;
  activeIndex?: number;
  activeOuterRadius?: number | string;
  onMouseEnter?: (data: Record<string, unknown>, index: number) => void;
  onMouseLeave?: () => void;
  children?: ReactNode;
}

const resolveRadius = (value: number | string | undefined, base: number) => {
  if (typeof value === 'number') {
    return value;
  }
  if (typeof value === 'string' && value.endsWith('%')) {
    const numeric = Number.parseFloat(value);
    if (Number.isFinite(numeric)) {
      return (numeric / 100) * base;
    }
  }
  return value ? Number(value) : base;
};

const polarToCartesian = (radius: number, angle: number) => ({
  x: 100 + radius * Math.cos(angle),
  y: 100 + radius * Math.sin(angle),
});

const buildPath = (start: number, end: number, inner: number, outer: number) => {
  const largeArc = end - start <= Math.PI ? '0' : '1';
  const startOuter = polarToCartesian(outer, start);
  const endOuter = polarToCartesian(outer, end);
  const startInner = polarToCartesian(inner, end);
  const endInner = polarToCartesian(inner, start);

  if (inner <= 0) {
    return `M ${startOuter.x} ${startOuter.y} A ${outer} ${outer} 0 ${largeArc} 1 ${endOuter.x} ${endOuter.y} L 100 100 Z`;
  }

  return `M ${startOuter.x} ${startOuter.y} A ${outer} ${outer} 0 ${largeArc} 1 ${endOuter.x} ${endOuter.y} L ${startInner.x} ${startInner.y} A ${inner} ${inner} 0 ${largeArc} 0 ${endInner.x} ${endInner.y} Z`;
};

export const Pie = ({
  data,
  dataKey,
  nameKey,
  innerRadius,
  outerRadius,
  activeIndex = -1,
  activeOuterRadius,
  onMouseEnter,
  onMouseLeave,
  children,
}: PieProps) => {
  const { showTooltip, hideTooltip } = usePieChartContext();
  const cells = useMemo(() => Children.toArray(children).filter(isValidElement) as ReactElement<CellProps>[], [children]);
  const entries = data as Record<string, unknown>[];
  const total = entries.reduce((sum, item) => {
    const raw = item[dataKey];
    const value = typeof raw === 'number' ? raw : Number(raw ?? 0);
    return sum + (Number.isFinite(value) ? value : 0);
  }, 0);
  let cursor = -Math.PI / 2;
  const baseRadius = 90;
  const inner = Math.max(0, resolveRadius(innerRadius, baseRadius));
  const baseOuter = Math.max(inner + 2, resolveRadius(outerRadius, baseRadius));

  return (
    <svg viewBox="0 0 200 200" style={{ width: '100%', height: '100%' }}>
      {total === 0
        ? null
        : entries.map((entry, index) => {
            const raw = entry[dataKey];
            const value = typeof raw === 'number' ? raw : Number(raw ?? 0);
            const ratio = total === 0 ? 0 : value / total;
            const angle = ratio * Math.PI * 2;
            if (!Number.isFinite(angle) || angle <= 0) {
              return null;
            }
            const startAngle = cursor;
            const endAngle = cursor + angle;
            cursor = endAngle;
            const outer = index === activeIndex && activeOuterRadius
              ? Math.max(inner + 2, resolveRadius(activeOuterRadius, baseOuter))
              : baseOuter;
            const path = buildPath(startAngle, endAngle, inner, outer);
            const fill = cells[index]?.props.fill ?? '#6366f1';
            const stroke = cells[index]?.props.stroke ?? '#ffffff';
            const strokeWidth = cells[index]?.props.strokeWidth ?? 1;
            const midAngle = (startAngle + endAngle) / 2;
            const tooltipRadius = (inner + outer) / 2;
            const centroid = polarToCartesian(tooltipRadius, midAngle);
            const name = nameKey ? (entry[nameKey] as string | undefined) : undefined;

            return (
              <path
                key={`pie-slice-${index}`}
                d={path}
                fill={fill}
                stroke={stroke}
                strokeWidth={strokeWidth}
                onMouseEnter={() => {
                  onMouseEnter?.(entry, index);
                  showTooltip({
                    visible: true,
                    x: (centroid.x / 200) * 100,
                    y: (centroid.y / 200) * 100,
                    value: Number.isFinite(value) ? value : 0,
                    name,
                    payload: entry,
                  });
                }}
                onMouseLeave={() => {
                  onMouseLeave?.();
                  hideTooltip();
                }}
              />
            );
          })}
    </svg>
  );
};

interface TooltipProps {
  formatter?: TooltipFormatter;
}

export const Tooltip = ({ formatter }: TooltipProps) => {
  const { tooltip } = usePieChartContext();

  if (!tooltip.visible) {
    return null;
  }

  let value: ReactNode = tooltip.value.toLocaleString('it-IT', { maximumFractionDigits: 0 });
  let name: ReactNode = tooltip.name ?? '';

  if (formatter) {
    const result = formatter(tooltip.value, tooltip.name, { payload: tooltip.payload });
    if (Array.isArray(result)) {
      [value, name] = result;
    } else {
      value = result;
    }
  }

  return (
    <div
      style={{
        position: 'absolute',
        pointerEvents: 'none',
        top: `${tooltip.y}%`,
        left: `${tooltip.x}%`,
        transform: 'translate(-50%, -110%)',
        background: 'rgba(15, 23, 42, 0.9)',
        color: '#fff',
        padding: '6px 8px',
        borderRadius: 8,
        fontSize: 12,
        minWidth: 80,
        textAlign: 'center',
        boxShadow: '0 4px 12px rgba(15, 23, 42, 0.25)',
        whiteSpace: 'nowrap',
      }}
    >
      {name && <div style={{ opacity: 0.8, marginBottom: 2 }}>{name}</div>}
      <div style={{ fontWeight: 600 }}>{value}</div>
    </div>
  );
};
