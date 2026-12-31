import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import MyTicketsPage from '../MyTickets';

function response(body: unknown) {
  return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
}

const recentCreatedAt = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
const activeUntil = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
const expiredAt = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();

const bookings = [
  {
    id: 'upcoming-1', bookingRef: 'DEMO-UTS-ABCDE123', type: 'UNRESERVED', status: 'CONFIRMED',
    source: { code: 'BKG', name: 'Banka Ghat', city: 'Patna' }, destination: { code: 'PNBE', name: 'Patna Junction', city: 'Patna' },
    journeyDate: '2026-12-18', createdAt: recentCreatedAt, validUntil: activeUntil, distanceKm: 17,
  },
  {
    id: 'completed-1', bookingRef: 'DEMO-UTS-COMPLETE', type: 'UNRESERVED', status: 'CONFIRMED',
    source: { code: 'BKG', name: 'Banka Ghat', city: 'Patna' }, destination: { code: 'PNBE', name: 'Patna Junction', city: 'Patna' },
    journeyDate: '2026-12-10', createdAt: recentCreatedAt, validUntil: expiredAt, distanceKm: 17,
  },
  {
    id: 'cancelled-1', bookingRef: 'DEMO-UTS-CANCEL01', type: 'UNRESERVED', status: 'CANCELLED',
    source: { code: 'BKG', name: 'Banka Ghat', city: 'Patna' }, destination: { code: 'PNBE', name: 'Patna Junction', city: 'Patna' },
    journeyDate: '2026-12-10', createdAt: recentCreatedAt, validUntil: null, distanceKm: 17,
  },
  {
    id: 'pending-1', bookingRef: 'DEMO-UTS-PENDING1', type: 'UNRESERVED', status: 'PENDING_PAYMENT',
    source: { code: 'BKG', name: 'Banka Ghat', city: 'Patna' }, destination: { code: 'PNBE', name: 'Patna Junction', city: 'Patna' },
    journeyDate: '2026-12-18', createdAt: recentCreatedAt, validUntil: null, distanceKm: 17,
  },
];

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/tickets']}>
        <Routes>
          <Route path="/tickets" element={<MyTicketsPage />} />
          <Route path="/unreserved" element={<h1>Unreserved booking</h1>} />
          <Route path="/tickets/:id" element={<h1>Booking details</h1>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('My Bookings status filters', () => {
  it('shows the screenshot-style card list and filters Upcoming, Completed, Cancelled, and All', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), 'http://localhost');
      if (url.pathname === '/api/bookings') return response({ bookings, meta: { page: 1, pageSize: 100, total: bookings.length, totalPages: 1 } });
      return response({});
    }));
    const user = userEvent.setup();
    setup();

    expect(await screen.findByRole('heading', { name: 'My Bookings' })).toBeInTheDocument();
    expect(screen.getByText('Tickets from last 45 days are displayed')).toBeInTheDocument();
    expect(await screen.findByText('UTS: ABCDE123')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Upcoming (1)' })).toBeInTheDocument();
    expect(screen.queryByText('UTS: COMPLETE')).not.toBeInTheDocument();

    await user.click(screen.getAllByRole('tab', { name: 'Completed' })[0]!);
    expect(screen.getByRole('heading', { name: 'Completed (1)' })).toBeInTheDocument();
    expect(screen.getByText('UTS: COMPLETE')).toBeInTheDocument();
    expect(screen.queryByText('UTS: ABCDE123')).not.toBeInTheDocument();

    await user.click(screen.getAllByRole('tab', { name: 'Cancelled' })[0]!);
    expect(screen.getByRole('heading', { name: 'Cancelled (1)' })).toBeInTheDocument();
    expect(screen.getByText('UTS: CANCEL01')).toBeInTheDocument();

    await user.click(screen.getAllByRole('tab', { name: 'All' })[0]!);
    expect(screen.getByRole('heading', { name: 'All (4)' })).toBeInTheDocument();
    expect(screen.getByText('UTS: PENDING1')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Book Again' })[0]).toHaveAttribute('href', expect.stringContaining('/unreserved?from=BKG&to=PNBE'));

    await user.click(screen.getAllByRole('link', { name: 'View Details' })[0]!);
    expect(screen.getByRole('heading', { name: 'Booking details' })).toBeInTheDocument();
  });

  it('renders the reference empty-ticket state without the completed-card heading row', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => response({ bookings: [], meta: { page: 1, pageSize: 100, total: 0, totalPages: 0 } })));
    setup();

    expect(await screen.findByText('No Tickets Found. Swipe down to refresh.')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Upcoming (0)' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('tab', { name: 'Upcoming' })[0]).toHaveAttribute('aria-selected', 'true');
  });
});
