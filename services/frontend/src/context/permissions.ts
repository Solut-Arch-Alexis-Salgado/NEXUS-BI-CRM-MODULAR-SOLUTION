import type { PermissionFlags } from '../lib';

const isPermissionsBypassEnabled = () => {
  const raw = import.meta.env?.VITE_PERMISSIONS_BYPASS;
  if (typeof raw !== 'string') {
    return false;
  }
  const normalized = raw.trim().toLowerCase();
  return normalized === 'true' || normalized === '1' || normalized === 'yes';
};

export const canArchive = (flags?: PermissionFlags | null): boolean => {
  if (isPermissionsBypassEnabled()) {
    return true;
  }
  return Boolean(flags?.archive ?? flags?.canArchive);
};

export const canTransition = (flags?: PermissionFlags | null): boolean => {
  if (isPermissionsBypassEnabled()) {
    return true;
  }
  return Boolean(flags?.transition ?? flags?.canTransition);
};
