import type { PipelineType } from '../../types';
import { normalizeStageToBE } from '../../domain/pipeline/rules';
import { httpClient } from '../api';

const resolveIdempotencyKey = (explicit?: string) => explicit ?? crypto.randomUUID();

interface TransitionParams {
  contactId: string;
  pipelineType: PipelineType;
  toStage: string;
  note?: string;
  idempotencyKey?: string;
}

interface PromoteParams {
  contactId: string;
  note?: string;
  idempotencyKey?: string;
}

interface ArchiveContactParams {
  contactId: string;
  reason: string;
  idempotencyKey?: string;
}

export const transition = async ({
  contactId,
  pipelineType,
  toStage,
  note,
  idempotencyKey,
}: TransitionParams) => {
  const key = resolveIdempotencyKey(idempotencyKey);
  await httpClient.post(
    '/pipeline/transition',
    {
      contactId,
      pipelineType,
      toStage: normalizeStageToBE(pipelineType, toStage),
      note,
    },
    {
      headers: {
        'Idempotency-Key': key,
      },
    },
  );
};

export const promote = async ({ contactId, note, idempotencyKey }: PromoteParams) => {
  const key = resolveIdempotencyKey(idempotencyKey);
  await httpClient.post(
    '/pipeline/promote',
    {
      contactId,
      note,
    },
    {
      headers: {
        'Idempotency-Key': key,
      },
    },
  );
};

export const archiveContact = async ({ contactId, reason, idempotencyKey }: ArchiveContactParams) => {
  const key = resolveIdempotencyKey(idempotencyKey);
  await httpClient.post(
    `/contacts/${contactId}/archive`,
    {
      reason,
    },
    {
      headers: {
        'Idempotency-Key': key,
      },
    },
  );
};
