import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { StationField } from '../StationPicker';
import { addRecentStation, getRecentStations } from '@/lib/recent';
import type { Station } from '@/lib/types';

const STATIONS: Station[] = [
  { code: 'PNBE', name: 'Patna Junction', city: 'Patna', state: 'Bihar', isPopular: true },
  { code: 'PPTA', name: 'Patliputra Junction', city: 'Patna', state: 'Bihar' },
  { code: 'HWH', name: 'Howrah Junction', city: 'Kolkata', state: 'West Bengal', isPopular: true },
  { code: 'NDLS', name: 'New Delhi', city: 'Delhi', state: 'Delhi', isPopular: true },
];

function mockFetch() {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input), 'http://localhost');
    let body: unknown;
    if (url.pathname === '/api/stations/popular') body = { results: STATIONS.filter((s) => s.isPopular) };
    else if (url.pathname === '/api/stations') {
      const q = (url.searchParams.get('q') ?? '').toLowerCase();
      body = { results: STATIONS.filter((s) => s.code.toLowerCase().startsWith(q) || s.name.toLowerCase().includes(q) || s.city.toLowerCase().includes(q)) };
    } else return new Response(JSON.stringify({ error: { code: 'NOT_FOUND', message: 'nf' } }), { status: 404 });
    return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  });
}

function Harness({ exclude, onPick, appearance, label = 'From' }: { exclude?: string; onPick?: (s: Station) => void; appearance?: 'default' | 'unreserved'; label?: 'From' | 'To' }) {
  const [v, setV] = useState<Station | null>(null);
  return <StationField id={label.toLowerCase()} label={label} value={v} excludeCode={exclude} appearance={appearance} onChange={(s) => { setV(s); onPick?.(s); }} />;
}

function setup(props: Parameters<typeof Harness>[0] = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><Harness {...props} /></QueryClientProvider>);
}

describe('StationPicker', () => {
  let fetchMock: ReturnType<typeof mockFetch>;
  beforeEach(() => { localStorage.clear(); fetchMock = mockFetch(); vi.stubGlobal('fetch', fetchMock); });
  afterEach(() => vi.unstubAllGlobals());

  it('shows popular stations with codes beside names', async () => {
    setup();
    await userEvent.click(screen.getByRole('button', { name: /from: not selected/i }));
    const list = await screen.findByRole('listbox', { name: /popular stations/i });
    const opts = within(list).getAllByRole('option');
    expect(opts).toHaveLength(3);
    expect(opts[0]).toHaveTextContent('Patna Junction');
    expect(opts[0]).toHaveTextContent('PNBE');
  });

  it('shows the Source search layout and lets the user select a recent station', async () => {
    addRecentStation(STATIONS[2]!);
    const onPick = vi.fn();
    setup({ appearance: 'unreserved', onPick });
    await userEvent.click(screen.getByRole('button', { name: /from: not selected/i }));

    expect(screen.getByRole('dialog', { name: 'Search Station' })).toBeInTheDocument();
    expect(screen.getByText('Source')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Select Station')).toBeInTheDocument();
    const recent = await screen.findByRole('listbox', { name: /recent station searches/i });
    const option = within(recent).getByRole('option');
    expect(option).toHaveTextContent('HOWRAH JUNCTION - HWH');
    expect(option).toHaveTextContent('WEST BENGAL');
    await userEvent.click(option);
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ code: 'HWH' }));
  });

  it('uses the Destination label for the To station search', async () => {
    setup({ appearance: 'unreserved', label: 'To' });
    await userEvent.click(screen.getByRole('button', { name: /to: not selected/i }));
    expect(screen.getByText('Destination')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Search destination' })).toBeInTheDocument();
  });

  it('records a station selected from Destination so it appears in Source recent searches', async () => {
    const destination = setup({ appearance: 'unreserved', label: 'To' });
    await userEvent.click(screen.getByRole('button', { name: /to: not selected/i }));
    await userEvent.type(await screen.findByRole('combobox', { name: 'Search destination' }), 'PNBE');
    const matches = await screen.findByRole('listbox', { name: /matching stations/i });
    await userEvent.click(within(matches).getByRole('option'));
    expect(getRecentStations()[0]?.code).toBe('PNBE');
    destination.unmount();

    setup({ appearance: 'unreserved', label: 'From' });
    await userEvent.click(screen.getByRole('button', { name: /from: not selected/i }));
    const recents = await screen.findByRole('listbox', { name: /recent station searches/i });
    expect(within(recents).getByRole('option')).toHaveTextContent('PATNA JUNCTION - PNBE');
  });

  it('autocompletes by name or code and selects with the keyboard', async () => {
    const onPick = vi.fn();
    setup({ onPick });
    await userEvent.click(screen.getByRole('button', { name: /from/i }));
    const input = await screen.findByRole('combobox', { name: /search stations/i });
    await userEvent.type(input, 'pat');
    const list = await screen.findByRole('listbox', { name: /matching stations/i });
    expect(within(list).getAllByRole('option')).toHaveLength(2);
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/api/stations?q=pat'), expect.anything());
    await userEvent.keyboard('{ArrowDown}{Enter}');
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ code: 'PPTA' }));
    expect(screen.getByRole('button', { name: /from: patliputra junction \(PPTA\)/i })).toBeInTheDocument();
    expect(getRecentStations()[0]!.code).toBe('PPTA');
  });

  it('handles unknown stations gracefully', async () => {
    setup();
    await userEvent.click(screen.getByRole('button', { name: /from/i }));
    await userEvent.type(await screen.findByRole('combobox'), 'zzzz');
    expect(await screen.findByText(/no station matches “zzzz”/i)).toBeInTheDocument();
  });

  it('lists recent searches and prevents choosing the excluded station', async () => {
    addRecentStation(STATIONS[2]!);
    const onPick = vi.fn();
    setup({ exclude: 'HWH', onPick });
    await userEvent.click(screen.getByRole('button', { name: /from/i }));
    const recent = await screen.findByRole('listbox', { name: /recent stations/i });
    const opt = within(recent).getByRole('option');
    expect(opt).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(opt);
    expect(onPick).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: /^clear$/i }));
    await waitFor(() => expect(screen.queryByRole('listbox', { name: /recent stations/i })).not.toBeInTheDocument());
  });

  it('searches the cached station catalog when an offline query cannot reach the API', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    qc.setQueryData(['stations', 'catalog-all'], { results: STATIONS });
    render(<QueryClientProvider client={qc}><Harness /></QueryClientProvider>);
    await userEvent.click(screen.getByRole('button', { name: /from/i }));
    await userEvent.type(await screen.findByRole('combobox'), 'pat');
    const list = await screen.findByRole('listbox', { name: /matching stations/i });
    expect(within(list).getAllByRole('option')).toHaveLength(2);
    expect(screen.getByText(/showing cached station data/i)).toBeInTheDocument();
  });

  it('shows an error state when the API is unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    setup();
    await userEvent.click(screen.getByRole('button', { name: /from/i }));
    await userEvent.type(await screen.findByRole('combobox'), 'pat');
    expect(await screen.findByRole('alert')).toHaveTextContent(/couldn't search stations/i);
  });
});
