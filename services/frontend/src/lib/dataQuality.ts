import type { Contact } from '../types';

export type DataQualitySeverity = 'info' | 'warning' | 'error';

export interface DataQualityBadge {
  key: string;
  label: string;
  severity: DataQualitySeverity;
}

const severityColor: Record<DataQualitySeverity, string> = {
  info: 'blue',
  warning: 'gold',
  error: 'red',
};

const differenceInDays = (from: Date, to: Date) =>
  Math.floor((from.getTime() - to.getTime()) / (1000 * 60 * 60 * 24));

export const evaluateContactDataQuality = (contact: Contact): DataQualityBadge[] => {
  const now = new Date();
  const badges: DataQualityBadge[] = [];

  if (!contact.email) {
    badges.push({ key: 'missing-email', label: 'Email mancante', severity: 'error' });
  }

  if (!contact.phone) {
    badges.push({ key: 'missing-phone', label: 'Telefono mancante', severity: 'warning' });
  }

  if (!contact.companyName) {
    badges.push({ key: 'missing-company', label: 'Ragione sociale mancante', severity: 'info' });
  }

  if (!contact.tags || contact.tags.length === 0) {
    badges.push({ key: 'missing-tags', label: 'Tag cliente da definire', severity: 'info' });
  }

  if (!contact.lastOrderDate) {
    badges.push({ key: 'no-orders', label: 'Nessun ordine registrato', severity: 'warning' });
  } else {
    const lastOrder = new Date(contact.lastOrderDate);
    const daysSinceOrder = differenceInDays(now, lastOrder);
    if (Number.isFinite(daysSinceOrder) && daysSinceOrder > 90) {
      badges.push({ key: 'stale-order', label: `Ultimo ordine ${daysSinceOrder}gg fa`, severity: 'warning' });
    }
  }

  return badges;
};

export const getDataQualityBadgeColor = (severity: DataQualitySeverity) => severityColor[severity];
