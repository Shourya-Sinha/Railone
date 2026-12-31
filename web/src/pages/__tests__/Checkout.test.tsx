import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import CheckoutPage from '../Checkout';

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { name: 'Demo User', walletBalancePaise: 50_000 }, refresh: vi.fn() }),
}));

const booking = {
  id: 'booking-1', bookingRef: 'DEMO-UTS-ABCDEFGH', type: 'UNRESERVED', status: 'PENDING_PAYMENT',
  source: { code: 'BKG', name: 'Banka Ghat', city: 'Patna' },
  destination: { code: 'PNBE', name: 'Patna Junction', city: 'Patna' },
  journeyDate: '2026-12-17', trainType: 'ORDINARY', classCode: 'II', adults: 1, children: 0,
  passengers: 1, distanceKm: 12, fare: { totalPaise: 1000, lines: [] }, totalPaise: 1000,
  fareTableVersion: 'test-v1', paymentMethod: null, qrPayload: null, holdExpiresAt: null,
  validFrom: null, validUntil: null, validityRule: 'Demo only', paidAt: null, cancelledAt: null,
  refundPaise: null, createdAt: '2026-12-17T00:00:00.000Z', cancellable: false, demoWarning: 'Demo only',
};

function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function setup() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/checkout/booking-1']}>
        <Routes><Route path="/checkout/:id" element={<CheckoutPage />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('screenshot-matched checkout', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), 'http://localhost');
      if (url.pathname === '/api/bookings/booking-1') return response({ booking });
      if (url.pathname === '/api/wallet') return response({ balancePaise: 50_000, transactions: [], meta: { total: 0 } });
      return response({});
    }));
  });

  it('shows all three payment methods, selected-row states, discount, Review, and method-specific CTA', async () => {
    const user = userEvent.setup();
    setup();

    expect(await screen.findByRole('heading', { name: 'Make Payment' })).toBeInTheDocument();
    expect(await screen.findByRole('radio', { name: /R-Wallet, balance ₹23.00/i })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Trip and payment summary' })).toHaveTextContent('BKG');
    expect(screen.getByRole('region', { name: 'Trip and payment summary' })).toHaveTextContent('PNBE');
    expect(screen.getByText('Pay ₹10')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Review/i })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('radio', { name: /R-Wallet, balance ₹23.00/i })).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByRole('radio', { name: 'UPI' })).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByRole('radio', { name: 'Other Payment Methods' })).toHaveAttribute('aria-checked', 'false');
    expect(screen.queryByRole('button', { name: /Pay Using/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: /R-Wallet, balance ₹23.00/i }));
    expect(screen.getByRole('radio', { name: /R-Wallet, balance ₹23.00/i })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('button', { name: 'Pay Using R-Wallet' })).toBeInTheDocument();
    expect(screen.queryByText('Discount Applied: 3%')).not.toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'UPI' }));
    expect(screen.getByRole('radio', { name: 'UPI' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText('Discount Applied: 3%')).toBeInTheDocument();
    expect(screen.getByText('Pay ₹9.70')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Pay Using UPI' }));
    const upiSheet = screen.getByRole('dialog', { name: 'Sandbox UPI' });
    expect(within(upiSheet).getByLabelText('UPI ID (sandbox)')).toBeInTheDocument();
    await user.click(within(upiSheet).getByRole('button', { name: 'Cancel' }));

    await user.click(screen.getByRole('radio', { name: 'Other Payment Methods' }));
    expect(screen.getByRole('radio', { name: 'Other Payment Methods' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('button', { name: 'Pay Using Other Payment Methods' })).toBeInTheDocument();
    expect(screen.getByText('Discount Applied: 3%')).toBeInTheDocument();
    expect(screen.getByText('Pay ₹9.70')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Review/i }));
    expect(screen.getByRole('button', { name: /Review/i })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(/no individual train or seat selected/i)).toBeInTheDocument();
  });
});
