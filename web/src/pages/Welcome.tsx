import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, CloudOff, Mail, MapPin, Search, ShieldCheck, TrainFront, UserRoundPlus } from 'lucide-react';
import { DemoStrip } from '@/components/DemoBanner';
import { api } from '@/lib/api';
import type { Station } from '@/lib/types';
import { Logo, LogoMark } from '@/components/Logo';
import { safeNext } from '@/lib/safeNext';

const slides = [
  { icon: TrainFront, title: 'Explore sample journeys', text: 'Browse station routes and simulated travel tools.' },
  { icon: MapPin, title: 'Find a sample station', text: 'Search public station names, cities, and codes.' },
  { icon: CloudOff, title: 'Offline-aware by design', text: 'Saved changes stay drafts until the server validates them.' },
  { icon: ShieldCheck, title: 'A prototype, clearly labeled', text: 'No real bookings, tickets, or payments are issued.' },
];

const linkButton = 'inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-200';

function WelcomeBrand() {
  return (
    <div className="flex flex-col items-center gap-1">
      <div className="flex items-center gap-2.5">
        <LogoMark className="size-11 drop-shadow-sm" />
        <span className="flex items-baseline text-[27px] leading-none tracking-tight text-brand-900 sm:text-[30px]">
          <span className="font-light">Railway</span><span className="font-black">One</span><span className="ml-1.5 text-lg font-extrabold text-saffron-500">Pro</span>
        </span>
      </div>
      <span className="text-[9px] font-semibold uppercase tracking-[0.24em] text-slate-500">Demo prototype</span>
    </div>
  );
}

export function WelcomePage() {
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const signInHref = next ? `/sign-in?next=${encodeURIComponent(next)}` : '/sign-in';
  const registerHref = next ? `/register?next=${encodeURIComponent(next)}` : '/register';
  const [active, setActive] = useState(0);
  const slide = slides[active]!;
  const SlideIcon = slide.icon;

  return (
    <div className="relative min-h-dvh overflow-hidden bg-[#e8f8ff]">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,#e4f8ff_0%,#edfaff_52%,#ffffff_100%)]" />
      <main className="relative mx-auto flex min-h-dvh w-full max-w-[590px] flex-col justify-between gap-7 px-4 pb-5 pt-5 sm:px-8 sm:pb-7 sm:pt-8">
        <div className="space-y-6 sm:space-y-7">
          <header className="flex justify-center py-2 sm:py-3">
            <WelcomeBrand />
          </header>

          <section aria-label="Account access" className="space-y-4">
            <Link to={signInHref} className="flex min-h-[72px] w-full items-center justify-center gap-2 rounded-[26px] border border-slate-200/90 bg-white px-4 py-4 text-slate-700 shadow-[0_8px_24px_rgba(39,92,130,0.09)] transition hover:border-brand-200 hover:shadow-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-200">
              <span className="text-[15px] font-medium sm:text-base">Registered user</span>
              <span className="text-[16px] font-extrabold text-brand-700 sm:text-lg">Login here</span>
              <ArrowRight className="size-5 shrink-0 text-brand-600" aria-hidden />
            </Link>

            <div className="rounded-[27px] border border-sky-100 bg-[#dceff8] px-4 py-5 sm:px-5 sm:py-6">
              <div className="mb-4 flex items-center justify-center gap-2 text-center">
                <UserRoundPlus className="size-5 text-brand-700" aria-hidden />
                <h1 className="text-lg font-extrabold text-slate-900">New user registration</h1>
              </div>
              <p className="mx-auto mb-4 max-w-sm text-center text-sm leading-relaxed text-slate-600">
                Create a demo account with your name, email, and password.
              </p>
              <Link aria-label="Create a demo account with name, email, and password" to={registerHref} className="flex min-h-[58px] items-center justify-between gap-3 rounded-full border border-sky-100 bg-white p-1.5 pl-4 shadow-sm transition hover:bg-sky-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-200">
                <span className="flex min-w-0 items-center gap-2.5 text-left text-sm font-semibold text-slate-600">
                  <Mail className="size-5 shrink-0 text-slate-500" aria-hidden />
                  <span className="truncate">Email &amp; password account</span>
                </span>
                <span className="shrink-0 rounded-full border border-sky-200 bg-[#eaf8fd] px-5 py-2.5 text-sm font-extrabold text-brand-700">Register</span>
              </Link>
              <div className="mt-4 flex items-center gap-3 text-center text-xs font-semibold text-slate-500">
                <span className="h-px flex-1 bg-white/90" />
                <span>OR EXPLORE WITHOUT AN ACCOUNT</span>
                <span className="h-px flex-1 bg-white/90" />
              </div>
            </div>

            <p className="px-2 text-center text-xs leading-relaxed text-slate-600">
              By continuing, you acknowledge this is an independent demo prototype. Fares, bookings, and payments are simulated.
            </p>
            <Link to="/guest" aria-label="Continue as guest, read-only preview" className={`${linkButton} rounded-full border border-brand-200 bg-white/90 text-slate-700 shadow-sm hover:bg-white`}>
              Continue as <span className="font-extrabold text-brand-700">Guest</span>
              <span className="text-xs font-medium text-slate-500">· read-only</span>
              <ArrowRight className="size-4 text-brand-600" aria-hidden />
            </Link>
            <p className="text-center text-[10px] font-semibold tracking-wide text-slate-400">RailwayOne Pro · Demo build</p>
          </section>
        </div>

        <section aria-label="Prototype information" className="rounded-[25px] border border-sky-100 bg-[#e2f4fc] p-4 shadow-[0_7px_22px_rgba(39,92,130,0.06)] sm:p-5">
          <div className="flex min-h-[76px] items-center gap-4" aria-live="polite">
            <div className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-white text-brand-700 shadow-sm sm:size-16">
              <SlideIcon className="size-7 sm:size-8" aria-hidden />
            </div>
            <div>
              <h2 className="font-extrabold leading-snug text-brand-900">{slide.title}</h2>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">{slide.text}</p>
            </div>
          </div>
          <div className="mt-3 flex justify-center gap-2" aria-label="Prototype information slides">
            {slides.map((item, index) => (
              <button
                key={item.title}
                type="button"
                aria-label={`Show slide ${index + 1}: ${item.title}`}
                aria-pressed={active === index}
                onClick={() => setActive(index)}
                className={`size-3.5 rounded-full border-2 border-brand-500 transition ${active === index ? 'bg-brand-600' : 'bg-transparent'}`}
              />
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}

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
