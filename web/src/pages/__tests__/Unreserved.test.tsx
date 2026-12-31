import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import UnreservedPage from '../Unreserved';
import type { Station, TrainType } from '@/lib/types';

const STATIONS: Record<string, Station> = {
  BKG: { code: 'BKG', name: 'Banka Ghat', city: 'Patna', state: 'Bihar' },
  PNBE: { code: 'PNBE', name: 'Patna Junction', city: 'Patna', state: 'Bihar' },
};
const fareFor: Record<TrainType, number> = { EXPRESS: 3500, ORDINARY: 1000, SUPERFAST: 5000 };

vi.mock('@/hooks/useOfflineSync', () => ({
  useOfflineSync: () => ({ online: true, onlineAuthenticated: true, submit: vi.fn() }),
}));

function response(body: unknown) {
  return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
}

function setup() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/unreserved?from=BKG&to=PNBE']}>
        <UnreservedPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Unreserved booking details', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), 'http://localhost');
      if (url.pathname === '/api/stations/BKG') return response({ station: STATIONS.BKG });
      if (url.pathname === '/api/stations/PNBE') return response({ station: STATIONS.PNBE });
      if (url.pathname === '/api/fares/quote') {
        const body = JSON.parse(String(init?.body ?? '{}')) as { trainType: TrainType; adults: number; children: number };
        const totalPaise = fareFor[body.trainType] * body.adults + Math.round(fareFor[body.trainType] / 2) * body.children;
        return response({ quote: {
          fareTableVersion: 'test-v1', disclaimer: 'Test fare only', trainType: body.trainType, classCode: 'II',
          perAdultPaise: fareFor[body.trainType], perChildPaise: Math.round(fareFor[body.trainType] / 2),
          adults: body.adults, children: body.children,
          lines: [{ label: `${body.trainType} adult`, quantity: body.adults, unitPaise: fareFor[body.trainType], amountPaise: fareFor[body.trainType] * body.adults }],
          totalPaise,
        } });
      }
      return response({ results: Object.values(STATIONS) });
    }));
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  });

  it('starts with Mail/Express and refreshes the displayed server quote for Ordinary and Superfast', async () => {
    const user = userEvent.setup();
    setup();

    const mailExpress = await screen.findByRole('radio', { name: 'MAIL/EXP' });
    expect(mailExpress).toHaveAttribute('aria-checked', 'true');
    const fare = screen.getByRole('region', { name: 'Fare' });
    expect(await within(fare).findByText('₹35')).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'ORDINARY' }));
    expect(await within(fare).findByText('₹10')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'RETURN' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Others' }));
    const sheet = screen.getByRole('dialog', { name: 'Other train types' });
    await user.click(within(sheet).getByRole('button', { name: /SUPERFAST/i }));
    const superfast = screen.getByRole('button', { name: /SUPERFAST, open other train types/i });
    expect(superfast).toHaveAttribute('aria-pressed', 'true');
    expect(await within(fare).findByText('₹50')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'RETURN' })).not.toBeInTheDocument();
  });

  it('shows the suburban-only warning instead of selecting a Return ticket on a non-suburban route', async () => {
    const user = userEvent.setup();
    setup();
    await screen.findByRole('radio', { name: 'MAIL/EXP' });
    await user.click(screen.getByRole('radio', { name: 'ORDINARY' }));
    const returnButton = await screen.findByRole('button', { name: 'RETURN' });
    await user.click(returnButton);

    const alert = screen.getByRole('alertdialog', { name: 'Return ticket restriction' });
    expect(within(alert).getByText('Return ticket allowed only for suburban routes')).toBeInTheDocument();
    await user.click(within(alert).getByRole('button', { name: 'OK' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
  });
});
