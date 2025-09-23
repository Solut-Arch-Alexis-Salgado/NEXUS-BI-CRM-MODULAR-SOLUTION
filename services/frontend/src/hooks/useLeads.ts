import { useQuery } from '@tanstack/react-query';
import { Api } from '../lib';
import type { GetLeadsParams } from '../lib';
import type { Lead } from '../types';

export const useLeads = (params?: GetLeadsParams) =>
  useQuery<Lead[]>({
    queryKey: ['leads', params],
    queryFn: () => Api.getLeads(params),
  });
