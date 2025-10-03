import { useQuery } from '@tanstack/react-query';
import { Api, queryClient } from '../lib';

const { getMembership } = Api;

export const useContactMembership = (contactId?: string) => {
  return useQuery({
    queryKey: ['membership', contactId],
    queryFn: () => {
      if (!contactId) {
        throw new Error('Contact ID is required to fetch membership');
      }
      return getMembership(contactId);
    },
    enabled: Boolean(contactId),
    staleTime: queryClient.getDefaultOptions().queries?.staleTime,
  });
};
