import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Api } from '../lib';
import type { Contact } from '../types';

export const useContacts = () => {
  const query = useQuery({
    queryKey: ['contacts'],
    queryFn: Api.getContacts,
  });

  const sorted = useMemo<Contact[]>(() => {
    if (!query.data) {
      return [];
    }
    return [...query.data].sort((a, b) => (b.lifetimeValue ?? 0) - (a.lifetimeValue ?? 0));
  }, [query.data]);

  return {
    ...query,
    contacts: sorted,
  };
};
