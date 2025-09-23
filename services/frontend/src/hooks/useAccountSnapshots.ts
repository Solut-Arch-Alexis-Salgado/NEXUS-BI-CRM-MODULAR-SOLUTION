import { useQuery } from '@tanstack/react-query';
import { Api } from '../lib';
import type { GetAccountSnapshotsParams } from '../lib';
import type { AccountSnapshot } from '../types';

export const useAccountSnapshots = (params?: GetAccountSnapshotsParams) =>
  useQuery<AccountSnapshot[]>({
    queryKey: ['account-snapshots', params],
    queryFn: () => Api.getAccountSnapshots(params),
  });
