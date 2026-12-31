import { afterEach, describe, expect, it, vi } from 'vitest';

const cache = vi.hoisted(() => ({
  getCachedApiResponse: vi.fn(async (..._args: unknown[]): Promise<unknown> => null),
  setCachedApiResponse: vi.fn(async (..._args: unknown[]): Promise<void> => undefined),
}));
vi.mock('../offlineQueue', () => cache);

import { ApiError, api, setApiUserId } from '../api';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  setApiUserId(null);
});

describe('offline API cache', () => {
  it('uses cached booking reads only for the active account after a network failure', async () => {
    const response = { bookings: [{ id: 'booking-a' }] };
    setApiUserId('account-a');
    cache.getCachedApiResponse.mockResolvedValueOnce(response);
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Network down'); }));

    await expect(api('/bookings?scope=active')).resolves.toEqual(response);
    expect(cache.getCachedApiResponse).toHaveBeenCalledWith('account-a', '/bookings?scope=active');
  });

  it('does not fall back to stale private data after an authentication failure', async () => {
    setApiUserId('account-a');
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: false,
      status: 401,
      json: async () => ({ error: { code: 'UNAUTHENTICATED', message: 'Sign in again' } }),
    })));

    await expect(api('/bookings')).rejects.toMatchObject({ status: 401, code: 'UNAUTHENTICATED' });
    expect(cache.getCachedApiResponse).not.toHaveBeenCalled();
  });

  it('stores the full public station catalog independently of an account', async () => {
    setApiUserId('account-a');
    const response = { results: [{ code: 'PNBE', name: 'Patna Junction', city: 'Patna' }] };
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => response })));

    await expect(api('/stations?limit=500')).resolves.toEqual(response);
    expect(cache.setCachedApiResponse).toHaveBeenCalledWith('public', '/stations?limit=500', response);
  });

  it('retains the server error type when there is no cached response', async () => {
    cache.getCachedApiResponse.mockResolvedValueOnce(null);
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Network down'); }));
    await expect(api('/bookings')).rejects.toBeInstanceOf(ApiError);
  });
});
