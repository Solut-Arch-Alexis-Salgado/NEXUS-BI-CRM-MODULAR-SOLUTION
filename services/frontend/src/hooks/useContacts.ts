import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Api } from '../lib';
import type { Contact } from '../types';
import type { ContactFilters } from '../lib';

const STORAGE_KEY = 'nexus.crm.contacts.filters';

const readStoredFilters = (): ContactFilters => {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      return JSON.parse(stored) as ContactFilters;
    }
  } catch (error) {
    console.warn('Impossibile leggere i filtri contatti salvati', error);
  }
  return {
    tags: [],
    page: 1,
    pageSize: 24,
  };
};

const matchesFilters = (contact: Contact, filters: ContactFilters) => {
  if (filters.q) {
    const haystack = [contact.firstName, contact.lastName, contact.email, contact.company ?? contact.companyName]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    if (!haystack.includes(filters.q.toLowerCase())) {
      return false;
    }
  }
  if (filters.region && contact.region !== filters.region) {
    return false;
  }
  if (filters.province && contact.province !== filters.province) {
    return false;
  }
  if (filters.territory && filters.territory !== 'ALL' && contact.territory !== filters.territory) {
    return false;
  }
  if (filters.ownerId && contact.ownerId !== filters.ownerId) {
    return false;
  }
  if (filters.segment && contact.rfm?.segment !== filters.segment) {
    return false;
  }
  if (filters.clusterClienti && contact.clusters?.clienti !== filters.clusterClienti) {
    return false;
  }
  if (filters.clusterProdotti && contact.clusters?.prodotti !== filters.clusterProdotti) {
    return false;
  }
  if (filters.tags?.length) {
    const target = new Set((contact.tags ?? []).map((tag) => tag.toLowerCase()));
    if (!filters.tags.every((tag) => target.has(tag.toLowerCase()))) {
      return false;
    }
  }
  return true;
};

export const useContacts = () => {
  const [filters, setFilters] = useState<ContactFilters>(() => readStoredFilters());

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(filters));
    } catch (error) {
      console.warn('Impossibile salvare i filtri contatti', error);
    }
  }, [filters]);

  const query = useQuery({
    queryKey: ['contacts'],
    queryFn: () => Api.getContacts({ page: 1, pageSize: 250 }),
  });

  const contacts = useMemo<Contact[]>(() => {
    if (!query.data) {
      return [];
    }
    const filtered = query.data.items.filter((contact) => matchesFilters(contact, filters));
    return filtered.sort((a, b) => (b.lifetimeValue ?? 0) - (a.lifetimeValue ?? 0));
  }, [query.data, filters]);

  return {
    ...query,
    contacts,
    filters,
    pagination: filters.page && filters.pageSize
      ? { page: filters.page, pageSize: filters.pageSize, total: contacts.length }
      : undefined,
    setFilters,
  };
};
