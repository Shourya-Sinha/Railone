import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/lib/prisma.js', () => ({ prisma: {} }));

import { normalizeMutationKey } from '../../src/services/idempotency.js';

describe('client mutation idempotency keys', () => {
  it('normalizes UUID keys and treats a missing key as legacy non-idempotent input', () => {
    expect(normalizeMutationKey('9DB91540-03A3-4C09-AE85-A850CC12BE9C')).toBe('9db91540-03a3-4c09-ae85-a850cc12be9c');
    expect(normalizeMutationKey(undefined)).toBeUndefined();
    expect(normalizeMutationKey('')).toBeUndefined();
  });

  it('rejects malformed keys before a mutation reaches its transaction', () => {
    expect(() => normalizeMutationKey('not-a-uuid')).toThrow('Idempotency-Key must be a UUID');
  });
});
