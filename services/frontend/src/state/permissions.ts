import { useQuery } from '@tanstack/react-query';
import type { PermissionsResponse } from '../lib/api/permissions';
import { getMyPermissions, EMPTY_PERMISSIONS } from '../lib/api/permissions';

export type PermissionFlags = PermissionsResponse;

const QUERY_KEY = ['permissions', 'me'] as const;

export interface UsePermissionsOptions {
  enabled?: boolean;
}

export interface UsePermissionsResult {
  permissions: PermissionFlags;
  canPromote: boolean;
  canArchiveImmediate: boolean;
  canArchiveRequest: boolean;
  canTransitionForward: boolean;
  canTransitionBackward: boolean;
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
  refetch: () => Promise<unknown>;
}

export const usePermissions = (options?: UsePermissionsOptions): UsePermissionsResult => {
  const query = useQuery<PermissionsResponse, Error>({
    queryKey: QUERY_KEY,
    queryFn: getMyPermissions,
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    enabled: options?.enabled ?? true,
  });

  const permissions = query.data ?? EMPTY_PERMISSIONS;

  return {
    permissions,
    canPromote: permissions.canPromote,
    canArchiveImmediate: permissions.canArchiveImmediate,
    canArchiveRequest: permissions.canArchiveRequest,
    canTransitionForward: permissions.canTransitionForward,
    canTransitionBackward: permissions.canTransitionBackward,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error ?? null,
    refetch: async () => {
      const result = await query.refetch();
      return result;
    },
  };
};

export const permissionsQueryKey = QUERY_KEY;
