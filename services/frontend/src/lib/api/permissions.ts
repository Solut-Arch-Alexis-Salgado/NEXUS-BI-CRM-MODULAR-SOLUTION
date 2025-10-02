import { httpClient } from '../api';

export interface PermissionsResponse {
  canPromote: boolean;
  canArchiveImmediate: boolean;
  canArchiveRequest: boolean;
  canTransitionForward: boolean;
  canTransitionBackward: boolean;
}

export const EMPTY_PERMISSIONS: PermissionsResponse = {
  canPromote: false,
  canArchiveImmediate: false,
  canArchiveRequest: false,
  canTransitionForward: false,
  canTransitionBackward: false,
};

export const getMyPermissions = async (): Promise<PermissionsResponse> => {
  const response = await httpClient.get<PermissionsResponse>('/permissions/me');
  return {
    ...EMPTY_PERMISSIONS,
    ...response.data,
  } satisfies PermissionsResponse;
};

export type { PermissionsResponse as PermissionMap };
