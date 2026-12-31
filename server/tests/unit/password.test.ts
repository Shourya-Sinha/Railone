import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/config/env.js', () => ({ env: { SESSION_SECRET: 'unit-test-secret-for-mpin-hmac-which-is-long-enough', NODE_ENV: 'test' } }));

import { hashMpin, verifyMpin } from '../../src/lib/password.js';

describe('mPIN password hashing', () => {
  it('accepts only six digits and verifies a salted, peppered hash', async () => {
    const hash = await hashMpin('482915');
    expect(hash).not.toContain('482915');
    expect(await verifyMpin('482915', hash)).toBe(true);
    expect(await verifyMpin('482914', hash)).toBe(false);
    expect(await verifyMpin('482915', 'invalid')).toBe(false);
  });

  it('rejects mPIN values that are not exactly six digits', async () => {
    await expect(hashMpin('12345')).rejects.toThrow('mPIN must be exactly six digits');
    expect(await verifyMpin('12345', 'invalid')).toBe(false);
  });
});
