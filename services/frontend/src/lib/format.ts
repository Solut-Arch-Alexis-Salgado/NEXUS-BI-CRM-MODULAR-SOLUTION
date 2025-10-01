const toDate = (input?: string | Date | null) => {
  if (!input) {
    return null;
  }
  const date = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return date;
};

export const formatDateIt = (input?: string | Date | null) => {
  const date = toDate(input);
  if (!date) {
    return '—';
  }
  return date.toLocaleDateString('it-IT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
};

export const formatTimeIt = (input?: string | Date | null) => {
  const date = toDate(input);
  if (!date) {
    return '—';
  }
  return date.toLocaleTimeString('it-IT', {
    hour: '2-digit',
    minute: '2-digit',
  });
};

export const formatEuro = (value?: number | null, options: Intl.NumberFormatOptions = {}) => {
  if (value === undefined || value === null || Number.isNaN(value)) {
    return '—';
  }
  return value.toLocaleString('it-IT', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
    ...options,
  });
};

export const formatCurrencyIt = (value?: number | null, options: Intl.NumberFormatOptions = {}) =>
  formatEuro(value, options);
