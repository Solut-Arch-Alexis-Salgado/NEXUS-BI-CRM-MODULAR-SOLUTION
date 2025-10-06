import { httpClient } from '../api';
import type { PermissionFlags, PermissionsResponse } from '../api-types';

interface ApiPermissionsResponse {
  user_id?: string;
  role?: string;
  canonical_role?: string;
  permissions?: Record<string, boolean> | null;
}

export const EMPTY_PERMISSION_FLAGS: PermissionFlags = {
  promote: false,
  transition: false,
  archive_immediate: false,
  archive_request: false,
  approve_archive: false,
  reject_archive: false,
};

export const EMPTY_PERMISSIONS: PermissionsResponse = {
  userId: '',
  role: '',
  canonicalRole: '',
  permissions: { ...EMPTY_PERMISSION_FLAGS },
};

export const getMyPermissions = async (): Promise<PermissionsResponse> => {
  const response = await httpClient.get<ApiPermissionsResponse>('/permissions/me');
  const data = response.data ?? {};

  const permissions: PermissionFlags = {
    ...EMPTY_PERMISSION_FLAGS,
    ...(data.permissions ?? {}),
  };

  return {
    userId: data.user_id ?? '',
    role: data.role ?? '',
    canonicalRole: data.canonical_role ?? data.role ?? '',
    permissions,
  } satisfies PermissionsResponse;
};

export type { PermissionFlags };
