import { createHash } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type MutationReceipt = {
  operation: string;
  requestHash: string;
  response: Prisma.JsonValue | null;
};

/** Accept only UUID mutation keys so the header is bounded and generated client-side. */
export function normalizeMutationKey(value: string | undefined): string | undefined {
  if (value == null || value === '') return undefined;
  if (value.length > 64 || !UUID_RE.test(value)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Idempotency-Key must be a UUID');
  }
  return value.toLowerCase();
}

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([, entry]) => entry !== undefined)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, entry]) => [key, canonicalize(entry)]),
    );
  }
  return value;
}

function requestDigest(input: unknown) {
  return createHash('sha256').update(JSON.stringify(canonicalize(input))).digest('hex');
}

function replay<T>(receipt: MutationReceipt, operation: string, digest: string): T {
  if (receipt.operation !== operation || receipt.requestHash !== digest) {
    throw new AppError(409, 'CONFLICT', 'This Idempotency-Key was already used for a different request');
  }
  if (receipt.response == null) {
    throw new AppError(409, 'CONFLICT', 'This request is still being processed; retry with the same Idempotency-Key');
  }
  return receipt.response as T;
}

export async function findIdempotentResponse<T>(
  userId: string,
  key: string | undefined,
  operation: string,
  input: unknown,
): Promise<T | undefined> {
  if (!key) return undefined;
  const receipt = await prisma.clientMutation.findUnique({ where: { userId_key: { userId, key } } });
  return receipt ? replay<T>(receipt, operation, requestDigest(input)) : undefined;
}

function isUniqueConstraintError(error: unknown): boolean {
  return !!error && typeof error === 'object' && 'code' in error && (error as { code?: unknown }).code === 'P2002';
}

/**
 * Store the successful response and domain mutation in the same database transaction. A
 * concurrent retry with the same user/key blocks on the unique index, then reads the receipt.
 * Failed operations roll back both the domain change and receipt, so the same request can retry.
 */
export async function runIdempotently<T>(
  userId: string,
  key: string | undefined,
  operation: string,
  input: unknown,
  run: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  const digest = requestDigest(input);
  if (!key) return prisma.$transaction((tx) => run(tx));

  try {
    return await prisma.$transaction(async (tx) => {
      const where = { userId_key: { userId, key } };
      const existing = await tx.clientMutation.findUnique({ where });
      if (existing) return replay<T>(existing, operation, digest);

      await tx.clientMutation.create({ data: { userId, key, operation, requestHash: digest } });
      const result = await run(tx);
      // Prisma Json values cannot contain Date objects; serialize exactly as the HTTP response does.
      const response = JSON.parse(JSON.stringify(result)) as Prisma.InputJsonValue;
      await tx.clientMutation.update({ where, data: { response } });
      return result;
    });
  } catch (error) {
    if (!isUniqueConstraintError(error)) throw error;
    const existing = await prisma.clientMutation.findUnique({ where: { userId_key: { userId, key } } });
    if (!existing) throw error;
    return replay<T>(existing, operation, digest);
  }
}
