import { render, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from '../useAuth';

const mocks = vi.hoisted(() => ({
  api: vi.fn(),
  setApiUserId: vi.fn(),
  getCachedUser: vi.fn(),
  setCachedUser: vi.fn(),
}));

vi.mock('@/lib/api', () => ({
  api: mocks.api,
  setApiUserId: mocks.setApiUserId,
  ApiError: class ApiError extends Error { constructor(public status: number) { super('API error'); } },
}));
vi.mock('@/lib/offlineQueue', () => ({ getCachedUser: mocks.getCachedUser, setCachedUser: mocks.setCachedUser }));

let currentAuth: ReturnType<typeof useAuth> | undefined;
function CaptureAuth() {
  currentAuth = useAuth();
  return null;
}

describe('web phone-session startup', () => {
  beforeEach(() => {
    localStorage.clear();
    mocks.api.mockReset().mockResolvedValue({ ok: true });
    mocks.setApiUserId.mockReset();
    mocks.getCachedUser.mockReset().mockResolvedValue(null);
    mocks.setCachedUser.mockReset().mockResolvedValue(undefined);
    currentAuth = undefined;
  });

  it('clears a persisted server session and cached user when a phone account is remembered', async () => {
    localStorage.setItem('railone.remembered-account.v1', JSON.stringify({ phone: '9876543210', name: 'Aarav Sharma' }));
    mocks.getCachedUser.mockResolvedValue({ id: 'cached-user', phone: '9876543210', name: 'Aarav Sharma', mpinEnabled: true });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(<QueryClientProvider client={queryClient}><AuthProvider><CaptureAuth /></AuthProvider></QueryClientProvider>);
    await waitFor(() => expect(currentAuth?.loading).toBe(false));

    expect(currentAuth?.rememberedAccount).toEqual({ phone: '9876543210', name: 'Aarav Sharma' });
    expect(currentAuth?.user).toBeNull();
    expect(mocks.api).toHaveBeenCalledWith('/auth/logout', { method: 'POST' });
    expect(mocks.api).not.toHaveBeenCalledWith('/auth/me');
    expect(mocks.setCachedUser).toHaveBeenCalledWith(null);
    expect(mocks.setApiUserId).toHaveBeenCalledWith(null);
  });
});
