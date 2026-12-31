import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { MapPin, Search } from 'lucide-react';
import { DemoStrip } from '@/components/DemoBanner';
import { api } from '@/lib/api';
import type { Station } from '@/lib/types';
import { Logo } from '@/components/Logo';
import { LoginPage } from './Login';

const linkButton = 'inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-200';

export const WelcomePage = LoginPage;

export function GuestPreviewPage() {
  const [searchText, setSearchText] = useState('');
  const stations = useQuery({
    queryKey: ['guest-stations'],
    queryFn: () => api<{ results: Station[] }>('/stations?limit=500'),
    staleTime: 30 * 60_000,
  });
  const normalizedSearch = searchText.trim().toLocaleLowerCase();
  const stationResults = (stations.data?.results ?? []).filter((station) =>
    [station.code, station.name, station.city].some((value) => value.toLocaleLowerCase().includes(normalizedSearch)),
  ).slice(0, 8);

  return (
    <div className="min-h-dvh bg-[linear-gradient(180deg,#e8f9ff_0%,#f2fbff_56%,#ffffff_100%)]">
      <DemoStrip />
      <main className="mx-auto flex min-h-[calc(100dvh-24px)] w-full max-w-xl flex-col px-4 pb-8 pt-5 sm:px-8 sm:pt-8">
        <header className="mb-8 flex justify-center"><Logo /></header>
        <section className="rounded-[28px] border border-white bg-white/95 p-5 shadow-[0_10px_34px_rgba(27,70,120,0.10)] sm:p-7">
          <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-brand-700">Guest preview · read only</p>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-brand-900">Explore the prototype</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">You can look around this preview without an account. Guest mode does not create bookings or tickets and cannot access profile, wallet, or payment features.</p>
          <div className="mt-5 rounded-2xl bg-sky-50 p-4">
            <label htmlFor="guest-station-search" className="mb-2 block text-sm font-bold text-slate-800">Browse sample stations</label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
              <input id="guest-station-search" value={searchText} onChange={(event) => setSearchText(event.target.value)} placeholder="Name, city, or station code" className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100" />
            </div>
            {stations.isPending ? <p className="mt-3 text-xs text-slate-500" role="status">Loading the public sample catalog…</p> : null}
            {stations.isError && !stations.data ? <p className="mt-3 text-xs text-amber-800" role="status">The catalog is not cached on this device yet. Connect once to load the sample stations.</p> : null}
            {stationResults.length ? <ul aria-label="Sample station results" className="mt-3 divide-y divide-sky-100 rounded-xl bg-white px-3">{stationResults.map((station) => <li key={station.code} className="flex items-center gap-3 py-2.5"><MapPin className="size-4 shrink-0 text-brand-600" aria-hidden /><span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-800">{station.name}<span className="ml-1 font-normal text-slate-500">· {station.city}</span></span><code className="rounded bg-brand-50 px-2 py-1 text-xs font-bold text-brand-800">{station.code}</code></li>)}</ul> : null}
            {stations.data && normalizedSearch && stationResults.length === 0 ? <p className="mt-3 text-xs text-slate-500">No matching station in the sample catalog.</p> : null}
            {stations.isError && stations.data && stationResults.length ? <p className="mt-2 text-[11px] text-amber-800">Showing cached public data; check current details when online.</p> : null}
          </div>
          <ul className="mt-4 space-y-3 text-sm text-slate-700">
            <li className="rounded-xl bg-sky-50 p-3"><strong>Simulated journey tools</strong><span className="mt-1 block text-xs text-slate-500">Schedules, availability, and fares are examples only—not live rail information.</span></li>
            <li className="rounded-xl bg-amber-50 p-3"><strong>Offline safety</strong><span className="mt-1 block text-xs text-slate-600">A saved booking draft is not a ticket. Payment remains online-only and server-validated.</span></li>
          </ul>
          <div className="mt-6 grid gap-2 sm:grid-cols-2">
            <Link to="/sign-in" className={`${linkButton} bg-brand-600 text-white hover:bg-brand-700`}>Sign in</Link>
            <Link to="/register" className={`${linkButton} border border-slate-300 bg-white text-slate-800 hover:bg-slate-50`}>Create demo account</Link>
          </div>
          <Link to="/welcome" className="mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-xl text-sm font-semibold text-brand-700 hover:bg-brand-50">Back to welcome</Link>
        </section>
        <p className="mt-5 text-center text-[11px] leading-relaxed text-slate-500">Independent prototype · Not an official railway service</p>
      </main>
    </div>
  );
}
