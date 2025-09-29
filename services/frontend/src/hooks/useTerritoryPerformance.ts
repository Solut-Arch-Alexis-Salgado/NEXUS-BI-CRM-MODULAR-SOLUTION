import { useQuery } from '@tanstack/react-query';
import { Api } from '../lib';
import type { TerritoryPerformance } from '../types';

export const useTerritoryPerformance = () =>
  useQuery<TerritoryPerformance[]>({
    queryKey: ['territory-performance'],
    queryFn: () => Api.getTerritoryPerformance(),
  });
