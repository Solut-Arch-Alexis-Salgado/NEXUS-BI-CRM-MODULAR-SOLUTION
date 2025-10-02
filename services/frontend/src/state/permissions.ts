import { useQuery } from '@tanstack/react-query';
import type { PermissionFlags, PermissionsResponse } from '../lib/api-types';
import { getMyPermissions, EMPTY_PERMISSIONS } from '../lib/api/permissions';

const QUERY_KEY = ['permissions', 'me'] as const;

export interface UsePermissionsOptions {
  enabled?: boolean;
}

export interface UsePermissionsResult {
  permissions: PermissionFlags;
  userId: string;
  role: string;
  canonicalRole: string;
  canPromote: boolean;
  canArchiveImmediate: boolean;
  canArchiveRequest: boolean;
  canTransition: boolean;
  canTransitionForward: boolean;
  canTransitionBackward: boolean;
  canApproveArchive: boolean;
  canRejectArchive: boolean;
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

  const response = query.data ?? EMPTY_PERMISSIONS;
  const permissions = response.permissions;
  const canTransition = Boolean(permissions.transition);

  return {
    permissions,
    userId: response.userId,
    role: response.role,
    canonicalRole: response.canonicalRole,
    canPromote: Boolean(permissions.promote),
    canArchiveImmediate: Boolean(permissions.archive_immediate),
    canArchiveRequest: Boolean(permissions.archive_request),
    canTransition,
    canTransitionForward: canTransition,
    canTransitionBackward: canTransition,
    canApproveArchive: Boolean(permissions.approve_archive),
    canRejectArchive: Boolean(permissions.reject_archive),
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
