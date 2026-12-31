import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ProfilePage from '../Profile';

const toast = vi.fn();

vi.mock('@/hooks/useAuth', () => ({
  ME_KEY: ['me'],
  useAuth: () => ({
    user: {
      id: 'user-1', email: 'indrajeet@example.test', name: 'Indrajeet Kumar', phone: '9876543210',
      role: 'USER', walletBalancePaise: 2300, preferences: {}, createdAt: '2026-01-01T00:00:00.000Z',
      passwordEnabled: true, mpinEnabled: false,
    },
    logout: vi.fn(), updateUser: vi.fn(),
  }),
}));
vi.mock('@/hooks/useOfflineSync', () => ({ useOfflineSync: () => ({ submit: vi.fn(async () => ({ state: 'SYNCED', data: {} })) }) }));
vi.mock('@/hooks/useToast', () => ({ useToast: () => toast }));
vi.mock('@/hooks/useInstallPrompt', () => ({ useInstallPrompt: () => ({ installed: false, canInstall: false, install: vi.fn() }) }));

function response(body: unknown) {
  return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
}

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/profile']}>
        <Routes>
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/history" element={<h1>Transactions</h1>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('screenshot-style profile', () => {
  beforeEach(() => {
    toast.mockReset();
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), 'http://localhost');
      if (url.pathname === '/api/wallet') return response({ balancePaise: 2300 });
      return response({});
    }));
  });

  it('renders the profile header, wallet, completion, saved passengers, and six feature tiles', async () => {
    setup();

    expect(await screen.findByRole('heading', { name: 'INDRAJEET KUMAR' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /View Details/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Edit Details/ })).toBeInTheDocument();
    expect(await screen.findByText('₹23.00')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Profile Complete' })).toBeInTheDocument();
    expect(screen.getByText('Saved Passengers')).toBeInTheDocument();
    for (const label of ['Change Password', 'My Account', 'Transfer Ticket', 'My Transactions', 'Link Your Aadhaar']) {
      expect(screen.getByRole('button', { name: new RegExp(label, 'i') })).toBeInTheDocument();
    }
    expect(screen.getByRole('switch', { name: 'Biometric login unavailable on web' })).toBeDisabled();
  });

  it('keeps profile actions connected to their screens or prototype notices', async () => {
    const user = userEvent.setup();
    const page = setup();

    await user.click(await screen.findByRole('button', { name: /My Transactions/i }));
    expect(await screen.findByRole('heading', { name: 'Transactions' })).toBeInTheDocument();

    page.unmount();
    setup();
    await user.click(await screen.findByRole('button', { name: /Link Your Aadhaar/i }));
    expect(toast).toHaveBeenCalledWith(expect.stringContaining('Do not enter real Aadhaar details'));
  });
});
