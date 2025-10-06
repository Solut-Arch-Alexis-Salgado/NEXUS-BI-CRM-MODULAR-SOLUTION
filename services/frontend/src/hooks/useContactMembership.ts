import { useMutation, useQuery } from '@tanstack/react-query';
import type { CreateContactMembershipPayload, ContactMembershipResponse } from '../lib';
import { Api, queryClient } from '../lib';
import type { PipelineType } from '../types';

const { getContactMembership, createContactMembership } = Api;

const normalizeMembership = (
  membership?: ContactMembershipResponse | null,
): {
  exists: boolean;
  pipeline: PipelineType | null;
  stage: string | null;
  updatedAt: string | null;
} => ({
  exists: membership?.exists ?? false,
  pipeline: (membership?.pipeline ?? null) as PipelineType | null,
  stage: membership?.stage ?? null,
  updatedAt: membership?.updatedAt ?? null,
});

export const useContactMembership = (contactId?: string) => {
  const query = useQuery({
    queryKey: ['membership', contactId],
    queryFn: async () => {
      if (!contactId) {
        throw new Error('Contact ID is required to fetch membership');
      }
      const response = await getContactMembership(contactId);
      console.debug('[useContactMembership] fetched membership', { contactId, response });
      return response;
    },
    enabled: Boolean(contactId),
    staleTime: queryClient.getDefaultOptions().queries?.staleTime,
  });

  const createMembership = useMutation({
    mutationFn: async (payload: CreateContactMembershipPayload) => {
      if (!contactId) {
        throw new Error('Contact ID is required to create membership');
      }
      console.debug('[useContactMembership] creating membership', { contactId, payload });
      const response = await createContactMembership(contactId, payload);
      return response;
    },
    onSuccess: (response) => {
      if (!contactId) {
        return;
      }
      queryClient.setQueryData(['membership', contactId], response);
      console.debug('[useContactMembership] membership created', { contactId, response });
    },
  });

  const membership = normalizeMembership(query.data);

  return {
    ...query,
    ...membership,
    createMembership,
  };
};
