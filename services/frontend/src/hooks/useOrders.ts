import { useQuery } from '@tanstack/react-query';
import { Api } from '../lib';
import type { Order } from '../types';

export const useOrders = () =>
  useQuery<Order[]>({
    queryKey: ['orders'],
    queryFn: Api.getOrders,
  });
