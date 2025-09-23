import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Api } from '../lib';
import type { GetPivotParams } from '../lib';
import type { PivotQuery, PivotResult } from '../types';

const defaultQuery: PivotQuery = {
  dimensions: ['mese', 'categoria'],
  measures: ['ricavi', 'ordini', 'aov'],
};

export const usePivotData = (query: PivotQuery = defaultQuery) => {
  const params: GetPivotParams = { query };
  const result = useQuery<PivotResult>({
    queryKey: ['pivot', query],
    queryFn: () => Api.getPivot(params),
  });

  const columns = useMemo(() => {
    if (!result.data?.rows?.length) {
      return [] as string[];
    }
    return Object.keys(result.data.rows[0]);
  }, [result.data]);

  return {
    ...result,
    columns,
  };
};
