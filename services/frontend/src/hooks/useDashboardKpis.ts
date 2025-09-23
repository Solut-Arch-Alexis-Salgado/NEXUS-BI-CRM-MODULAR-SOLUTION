import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Api } from '../lib';
import type { GetKpisParams } from '../lib';
import type { KpiValue, MetricKey } from '../types';

type KpiLookup = Partial<Record<MetricKey, KpiValue>>;

export const useDashboardKpis = (params?: GetKpisParams) => {
  const query = useQuery({
    queryKey: ['kpis', params],
    queryFn: () => Api.getKpis(params),
  });

  const filteredData = useMemo<KpiValue[]>(() => {
    if (!query.data) {
      return [] as KpiValue[];
    }
    if (params?.metricKeys?.length) {
      const keys = new Set(params.metricKeys);
      return query.data.filter((kpi: KpiValue) => keys.has(kpi.key));
    }
    return query.data;
  }, [params?.metricKeys, query.data]);

  const lookup = useMemo<KpiLookup>(() => {
    return filteredData.reduce<KpiLookup>((acc, item) => {
      acc[item.key] = item;
      return acc;
    }, {});
  }, [filteredData]);

  return {
    ...query,
    kpis: filteredData,
    lookup,
  };
};
