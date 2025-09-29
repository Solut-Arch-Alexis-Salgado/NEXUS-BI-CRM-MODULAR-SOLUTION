import { useQuery } from '@tanstack/react-query';
import { Api } from '../lib';
import type { GetAccountSnapshotsParams } from '../lib';
import type { AccountSnapshot } from '../types';

export const useAccountSnapshots = (params?: GetAccountSnapshotsParams) => {
  const normalizedParams = params
    ? {
        ...params,
        territory: params.territory === 'ALL' ? undefined : params.territory,
      }
    : undefined;

  return useQuery<AccountSnapshot[]>({
    queryKey: ['account-snapshots', normalizedParams],
    queryFn: () => Api.getAccountSnapshots(normalizedParams ?? {}),
  });
};
