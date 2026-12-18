import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import {
  ArrowDownUp, ArrowRight, Bell, CalendarDays, ChevronRight, CreditCard, DoorOpen, FileSearch, HelpCircle, History,
  LifeBuoy, MessageSquare, Plus, Radio, Search, ShieldAlert, Smartphone, Ticket, TrainFront, Wallet, Zap,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { api } from '@/lib/api';
import { addDays, istToday } from '@/lib/date';
import { fmtDay, inr } from '@/lib/format';
import { addRecentJourney, getRecentJourneys, type RecentJourney } from '@/lib/recent';
import { isValidPnr, isValidTrainNumber, validateJourney } from '@/lib/validation';
import type { Booking, PageMeta, Station } from '@/lib/types';
import { StationField } from '@/components/StationPicker';
import { BookingListItem } from '@/components/BookingListItem';
import { LogoMark } from '@/components/Logo';
import { Card, SectionTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Chip, Segmented } from '@/components/ui/Segmented';
import { Alert, EmptyState, ListSkeleton, ErrorState } from '@/components/ui/feedback';

type Mode = 'UNRESERVED' | 'RESERVED' | 'PLATFORM';
type Scene = 'reserved' | 'unreserved' | 'platform';

const PLANNERS: { to: string; label: string; scene: Scene }[] = [
  { to: '/reserved', label: 'Reserved', scene: 'reserved' },
  { to: '/unreserved', label: 'Unreserved', scene: 'unreserved' },
  { to: '/platform', label: 'Platform', scene: 'platform' },
];

const OFFERINGS = [
  { to: '/reserved', label: 'Search Trains', icon: Search, tone: 'bg-rose-50 text-rose-400' },
  { to: '/pnr', label: 'PNR Status', icon: FileSearch, tone: 'bg-emerald-50 text-emerald-700' },
  { to: '/platform', label: 'Platform Ticket', icon: TrainFront, tone: 'bg-sky-50 text-sky-700' },
  { to: '/running-status', label: 'Track Your Train', icon: Radio, tone: 'bg-amber-50 text-amber-500' },
  { to: '/unreserved', label: 'Unreserved Ticket', icon: DoorOpen, tone: 'bg-violet-100 text-violet-700' },
  { to: '/tickets', label: 'My Bookings', icon: Ticket, tone: 'bg-slate-100 text-slate-700' },
  { to: '/history', label: 'File Refund', icon: History, tone: 'bg-rose-50 text-rose-500' },
  { to: '/help', label: 'Help & Support', icon: LifeBuoy, tone: 'bg-indigo-100 text-indigo-700' },
];

const KNOWLEDGE = [
  { title: 'From steam to today', body: 'Rail travel has changed dramatically. Explore sample routes and compare your journey options.', scene: 'steam' as const },
  { title: 'A bridge above the clouds', body: 'Discover the stories behind remarkable railway engineering in our travel tips.', scene: 'bridge' as const },
  { title: 'Make every stop count', body: 'Check a sample train’s running status before you explore its route.', scene: 'landscape' as const },
];

function PlannerIllustration({ scene }: { scene: Scene }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 240 150" preserveAspectRatio="xMidYMid slice" className="h-full w-full">
      {scene === 'reserved' && (
        <>
          <rect width="240" height="150" fill="#c8ecf8" />
          <rect x="10" y="10" width="220" height="95" rx="15" fill="#447a90" />
          <rect x="18" y="17" width="204" height="80" rx="10" fill="#9fd5eb" />
          <circle cx="185" cy="36" r="13" fill="#ffdc7b" />
          <path d="M18 77 62 42l28 24 34-35 58 43 40-20v43H18Z" fill="#76b9ad" />
          <path d="m18 84 43-26 31 25 40-24 38 23 52-27v42H18Z" fill="#4d8c80" />
          <rect y="104" width="240" height="46" fill="#8d6c60" />
          <rect x="10" y="112" width="220" height="30" rx="10" fill="#c79775" />
          <rect x="24" y="121" width="192" height="21" rx="8" fill="#674f55" />
          <circle cx="67" cy="99" r="9" fill="#513f54" />
          <path d="M56 108q11-7 22 0l5 22H52Z" fill="#6d9b9b" />
          <circle cx="177" cy="98" r="9" fill="#d69c72" />
          <path d="M166 108q11-7 22 0l5 22h-32Z" fill="#647ea2" />
          <rect x="100" y="108" width="40" height="4" rx="2" fill="#f2d7a4" />
        </>
      )}
      {scene === 'unreserved' && (
        <>
          <rect width="240" height="150" fill="#e8c5c8" />
          <path d="M0 0h240v28H0Z" fill="#a85c68" />
          <rect x="12" y="29" width="216" height="73" rx="10" fill="#f2d7c7" />
          <rect x="22" y="37" width="196" height="55" rx="8" fill="#e3b1a9" />
          <path d="M28 74h184v22H28Z" fill="#708d96" />
          <path d="M18 105h204v17H18Z" fill="#775c65" />
          <path d="M0 132h240v18H0Z" fill="#bd7f7a" />
          <circle cx="73" cy="75" r="11" fill="#b66c63" />
          <path d="M59 87q14-9 28 0l8 36H55Z" fill="#e6514d" />
          <path d="m58 119-9 23M86 119l10 23" stroke="#4e5868" strokeWidth="7" strokeLinecap="round" />
          <circle cx="172" cy="71" r="10" fill="#d08c73" />
          <path d="M160 82q12-8 24 0l7 38h-38Z" fill="#547f9d" />
          <path d="m163 117-9 25M183 117l9 25" stroke="#5a4c62" strokeWidth="7" strokeLinecap="round" />
          <path d="M133 26v72M106 26v72" stroke="#fff4e6" strokeWidth="4" opacity=".85" />
        </>
      )}
      {scene === 'platform' && (
        <>
          <rect width="240" height="150" fill="#f1ddb5" />
          <path d="M0 24 86 0h154v25H0Z" fill="#9a8062" />
          <path d="M10 27 120 5M58 27 151 5M111 27 187 5M166 27 224 8" stroke="#e6c18a" strokeWidth="7" />
          <rect x="0" y="31" width="240" height="10" fill="#bcaa8d" />
          <rect x="22" y="44" width="200" height="65" rx="12" fill="#ed7e38" />
          <rect x="35" y="54" width="44" height="28" rx="5" fill="#365a69" />
          <rect x="86" y="54" width="38" height="28" rx="5" fill="#416979" />
          <rect x="131" y="54" width="38" height="28" rx="5" fill="#416979" />
          <rect x="176" y="54" width="32" height="28" rx="5" fill="#416979" />
          <path d="M28 90h190" stroke="#ffd279" strokeWidth="7" />
          <path d="M0 112h240v38H0Z" fill="#d2b486" />
          <path d="M10 132h220M34 119l-14 31m48-31-14 31m48-31-14 31m48-31-14 31m48-31-14 31" stroke="#615b57" strokeWidth="3" />
          <circle cx="61" cy="107" r="7" fill="#75505a" />
          <path d="M55 114h12l4 25H51Z" fill="#50739a" />
          <circle cx="185" cy="105" r="7" fill="#b6785f" />
          <path d="M179 112h12l4 25h-20Z" fill="#70566c" />
        </>
      )}
    </svg>
  );
}

function KnowledgeIllustration({ scene }: { scene: 'steam' | 'bridge' | 'landscape' }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 300 145" preserveAspectRatio="xMidYMid slice" className="h-full w-full">
      {scene === 'steam' && (
        <>
          <rect width="300" height="145" fill="#bfcbd0" />
          <path d="M0 0h300v63H0Z" fill="#d9e0e2" />
          <path d="M0 98 44 75l34 18 48-35 52 44 43-29 79 24v48H0Z" fill="#7b8e93" />
          <path d="M0 118h300v27H0Z" fill="#525f63" />
          <path d="M0 128h300m-265-12 17 29m32-29 17 29m32-29 17 29m32-29 17 29m32-29 17 29m32-29 17 29" stroke="#d1b48c" strokeWidth="4" />
          <rect x="44" y="76" width="122" height="31" rx="5" fill="#323b3e" />
          <rect x="60" y="62" width="56" height="22" rx="4" fill="#3f484b" />
          <rect x="75" y="52" width="15" height="18" fill="#343e42" />
          <path d="M78 48q-17-19 3-30 11-11 20-23 8 18-3 28 25-4 27 12 1 11-15 19Z" fill="#eef0ed" opacity=".82" />
          <rect x="166" y="86" width="49" height="21" fill="#59676a" />
          <circle cx="68" cy="111" r="13" fill="#252d30" /><circle cx="143" cy="111" r="13" fill="#252d30" /><circle cx="191" cy="111" r="10" fill="#252d30" />
        </>
      )}
      {scene === 'bridge' && (
        <>
          <rect width="300" height="145" fill="#8bd2ef" />
          <circle cx="247" cy="25" r="15" fill="#ffdf82" />
          <path d="M0 90 44 48l30 20 43-48 47 58 34-35 42 43 60-24v72H0Z" fill="#287a85" />
          <path d="m35 98 48-39 38 14 52-34 48 54 29-20 50 25v47H0Z" fill="#205d6d" />
          <path d="M0 110q50-14 100 0t100 0 100 0v35H0Z" fill="#74cbd5" />
          <path d="M15 86h270M26 86v37m54-37v37m54-37v37m54-37v37m54-37v37m44-37v37" stroke="#e6d0a8" strokeWidth="5" />
          <path d="M14 82h273" stroke="#5e655d" strokeWidth="8" />
          <path d="M14 76h273" stroke="#f2e4be" strokeWidth="3" />
        </>
      )}
      {scene === 'landscape' && (
        <>
          <rect width="300" height="145" fill="#9cdbef" />
          <path d="M0 99 56 39l41 40 49-58 59 72 35-46 60 47v51H0Z" fill="#397e72" />
          <path d="m9 115 58-50 44 41 42-45 51 50 37-37 57 35v36H0Z" fill="#23665e" />
          <path d="M0 107q80 15 145 0t155 0v38H0Z" fill="#67b6bf" />
          <path d="M16 120q75-17 150 0t134 0" fill="none" stroke="#f4deac" strokeWidth="5" />
          <path d="M18 129q75-17 150 0t134 0" fill="none" stroke="#555d5c" strokeWidth="3" />
          <rect x="87" y="84" width="93" height="27" rx="8" fill="#e77839" />
          <rect x="99" y="89" width="27" height="12" rx="3" fill="#365e6a" />
          <rect x="133" y="89" width="27" height="12" rx="3" fill="#365e6a" />
          <circle cx="109" cy="114" r="7" fill="#343a3d" /><circle cx="160" cy="114" r="7" fill="#343a3d" />
        </>
      )}
    </svg>
  );
}

function greetingName(name?: string) {
  if (!name) return 'traveller';
  return name.trim().split(/\s+/)[0] || 'traveller';
}

export function HomePage() {
  const { user, unread } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const today = istToday();
  const [mode, setMode] = useState<Mode>('UNRESERVED');
  const [from, setFrom] = useState<Station | null>(null);
  const [to, setTo] = useState<Station | null>(null);
  const [date, setDate] = useState(today);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [recentJourneys, setRecentJourneys] = useState<RecentJourney[]>([]);
  const [quick, setQuick] = useState<'PNR' | 'TRAIN'>('PNR');
  const [quickVal, setQuickVal] = useState('');
  const [quickErr, setQuickErr] = useState('');
  const [swapSpin, setSwapSpin] = useState(false);

  useEffect(() => { setRecentJourneys(getRecentJourneys()); }, []);
  useEffect(() => { setErrors({}); }, [mode]);
  useEffect(() => { if (mode === 'UNRESERVED' && date > addDays(today, 1)) setDate(today); }, [mode, date, today]);

  const bookings = useQuery({ queryKey: ['bookings', 'recent'], queryFn: () => api<{ bookings: Booking[]; meta: PageMeta }>('/bookings?pageSize=3') });
  const wallet = useQuery({ queryKey: ['wallet', 'summary'], queryFn: () => api<{ balancePaise: number }>('/wallet?pageSize=1') });

  const swap = () => { setFrom(to); setTo(from); setSwapSpin((s) => !s); setErrors({}); };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (mode === 'PLATFORM') {
      if (!from) return setErrors({ from: 'Select a station' });
      return nav(`/platform?station=${from.code}`);
    }
    const errs = validateJourney({ from, to, date, today, maxDaysAhead: mode === 'UNRESERVED' ? 1 : 60 });
    setErrors(errs as Record<string, string>);
    if (Object.keys(errs).length) return;
    addRecentJourney({ from: from!, to: to! });
    nav(`/${mode === 'UNRESERVED' ? 'unreserved' : 'reserved'}?from=${from!.code}&to=${to!.code}&date=${date}`);
  };

  const quickSubmit = (e: FormEvent) => {
    e.preventDefault();
    const v = quickVal.replace(/\D/g, '');
    if (quick === 'PNR') {
      if (!isValidPnr(v)) return setQuickErr('PNR must be 10 digits');
      nav(`/pnr?pnr=${v}`);
    } else {
      if (!isValidTrainNumber(v)) return setQuickErr('Train number must be 5 digits');
      nav(`/running-status?train=${v}`);
    }
  };

  const dateChips = mode === 'UNRESERVED' ? [today, addDays(today, 1)] : [today, addDays(today, 1), addDays(today, 2)];

  return (
    <div className="-mx-4 md:mx-0">
      <header className="no-print sticky top-0 z-20 -mx-0 flex h-[68px] items-center justify-between bg-white/95 px-4 backdrop-blur md:static md:mb-3 md:rounded-2xl md:px-2">
        <Link to="/profile" className="flex size-11 items-center justify-center rounded-full border border-slate-200 bg-white shadow-sm" aria-label="Open your profile">
          <LogoMark className="size-8" />
        </Link>
        <Link to="/" aria-label="RailwayOne Pro home" className="absolute left-1/2 -translate-x-1/2 text-[25px] tracking-tight text-slate-800">
          <span className="font-normal">Railway</span><span className="font-extrabold">One</span><span className="ml-1 text-[11px] font-bold uppercase tracking-[0.12em] text-brand-600">Pro</span>
        </Link>
        <Link to="/notifications" className="relative flex size-11 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:bg-slate-50" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}>
          <Bell className="size-5" />
          {unread > 0 && <span className="absolute right-2 top-2 size-2.5 rounded-full bg-brand-600 ring-2 ring-white" />}
        </Link>
      </header>

      <div className="space-y-8 px-4 pb-5 md:px-0">
        {(loc.state as { denied?: boolean } | null)?.denied && <Alert tone="warning" title="Administrator access required">Your account does not have permission to open the admin dashboard.</Alert>}

        <section aria-labelledby="journey-planner" className="pt-1">
          <p className="mb-1 text-sm font-medium text-slate-600">Hi, {greetingName(user?.name)}.</p>
          <h1 id="journey-planner" className="mb-4 text-[22px] font-extrabold tracking-tight text-[#182c5d]">Journey Planner</h1>
          <div className="grid grid-cols-3 gap-3">
            {PLANNERS.map((item) => (
              <Link key={item.to} to={item.to} className="group min-w-0 text-center">
                <span className="block aspect-[1.2] overflow-hidden rounded-[19px] bg-slate-100 shadow-sm ring-1 ring-slate-200/70 transition duration-200 group-hover:-translate-y-0.5 group-hover:shadow-card">
                  <PlannerIllustration scene={item.scene} />
                </span>
                <span className="mt-1.5 block text-[15px] font-medium leading-tight text-[#1b2540]">{item.label}</span>
              </Link>
            ))}
          </div>
        </section>

        <Link to="/help" className="flex items-center gap-3 rounded-[22px] border border-emerald-100 bg-gradient-to-r from-emerald-50 to-green-50 p-3.5 shadow-sm transition hover:shadow-card">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white shadow-sm"><Zap className="size-6 fill-current" /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-extrabold text-[#18315d]">Explore demo travel tips</span>
            <span className="mt-0.5 block text-[12px] leading-snug text-slate-600">Try sample routes and learn how bookings work</span>
          </span>
          <span className="shrink-0 text-[12px] font-semibold text-brand-700">Know more <ChevronRight className="inline size-4" /></span>
        </Link>

        <section aria-labelledby="offerings">
          <h2 id="offerings" className="mb-4 text-[21px] font-extrabold tracking-tight text-[#182c5d]">More Offerings</h2>
          <div className="grid grid-cols-4 gap-x-2 gap-y-6">
            {OFFERINGS.map(({ to, label, icon: Icon, tone }) => (
              <Link key={label} to={to} className="group flex min-w-0 flex-col items-center gap-2 text-center">
                <span className={clsx('flex aspect-square w-full max-w-[78px] items-center justify-center rounded-[19px] transition duration-200 group-hover:-translate-y-0.5 group-hover:shadow-card', tone)}>
                  <Icon className="size-[30px]" strokeWidth={2.5} aria-hidden />
                </span>
                <span className="min-h-[36px] max-w-[88px] text-[12.5px] font-medium leading-[1.35] text-[#1b2540]">{label}</span>
              </Link>
            ))}
          </div>
        </section>

        <section aria-labelledby="did-you-know">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 id="did-you-know" className="text-[21px] font-extrabold tracking-tight text-[#182c5d]">Do you know?</h2>
            <Link to="/help" className="inline-flex items-center text-xs font-semibold text-brand-700">Travel tips <ChevronRight className="size-4" /></Link>
          </div>
          <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:mx-0 md:px-0">
            {KNOWLEDGE.map((fact) => (
              <Link key={fact.title} to="/help" className="w-[78%] max-w-[280px] shrink-0 snap-start overflow-hidden rounded-[19px] bg-white shadow-card ring-1 ring-slate-200/70 transition hover:-translate-y-0.5 sm:w-[48%]">
                <span className="block h-[132px] overflow-hidden bg-slate-100"><KnowledgeIllustration scene={fact.scene} /></span>
                <span className="block p-3">
                  <span className="block text-[14px] font-bold leading-tight text-[#182c5d]">{fact.title}</span>
                  <span className="mt-1 block text-[11px] leading-relaxed text-slate-600">{fact.body}</span>
                </span>
              </Link>
            ))}
          </div>
        </section>

        <section aria-labelledby="quick-journey">
          <SectionTitle id="quick-journey">Plan a demo journey</SectionTitle>
          <Card className="p-4 md:p-5">
            <Segmented<Mode>
              label="Ticket type"
              value={mode}
              onChange={setMode}
              options={[{ value: 'UNRESERVED', label: 'Unreserved' }, { value: 'RESERVED', label: 'Reserved' }, { value: 'PLATFORM', label: 'Platform' }]}
            />
            <form onSubmit={submit} noValidate className="mt-4">
              {mode === 'PLATFORM' ? (
                <div className="rounded-2xl border border-slate-200 px-3 py-1">
                  <StationField label="Station" value={from} onChange={(s) => { setFrom(s); setErrors({}); }} error={errors.from} />
                </div>
              ) : (
                <div className="relative rounded-2xl border border-slate-200">
                  <div className="px-3 py-1"><StationField label="From" value={from} onChange={(s) => { setFrom(s); setErrors({}); }} error={errors.from} excludeCode={to?.code} /></div>
                  <div className="mx-3 border-t border-dashed border-slate-200" />
                  <div className="px-3 py-1"><StationField label="To" value={to} onChange={(s) => { setTo(s); setErrors({}); }} error={errors.to} excludeCode={from?.code} /></div>
                  <button type="button" onClick={swap} aria-label="Swap stations" className="absolute right-4 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200 bg-white text-brand-700 shadow-md transition hover:bg-brand-50">
                    <ArrowDownUp className={clsx('size-5 transition-transform duration-300', swapSpin && 'rotate-180')} />
                  </button>
                </div>
              )}

              {mode !== 'PLATFORM' && (
                <fieldset className="mt-4">
                  <legend className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500"><CalendarDays className="size-3.5" /> Journey date</legend>
                  <div className="flex flex-wrap items-center gap-2">
                    {dateChips.map((d, i) => <Chip key={d} active={date === d} onClick={() => setDate(d)}>{i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : fmtDay(d)}</Chip>)}
                    {mode === 'RESERVED' && (
                      <label className="relative inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium text-brand-800 ring-1 ring-inset ring-brand-200">
                        <CalendarDays className="size-4" />
                        {dateChips.includes(date) ? 'Pick date' : fmtDay(date)}
                        <input type="date" aria-label="Pick journey date" min={today} max={addDays(today, 60)} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" />
                      </label>
                    )}
                  </div>
                  {errors.date && <p role="alert" className="mt-1.5 text-sm text-red-600">{errors.date}</p>}
                  {mode === 'UNRESERVED' && <p className="mt-2 text-xs text-slate-500">Unreserved demo tickets are available for today or tomorrow.</p>}
                </fieldset>
              )}

              <Button type="submit" variant="primary" size="lg" block className="mt-5" icon={mode === 'RESERVED' ? <Search className="size-5" /> : <Ticket className="size-5" />}>
                {mode === 'UNRESERVED' ? 'Search trains & book ticket' : mode === 'RESERVED' ? 'Search trains' : 'Book platform ticket'}
              </Button>
            </form>

            {mode !== 'PLATFORM' && recentJourneys.length > 0 && (
              <div className="mt-4">
                <p className="mb-2 text-xs font-semibold text-slate-500">Recent searches</p>
                <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
                  {recentJourneys.map((j) => (
                    <button key={j.from.code + j.to.code} type="button" onClick={() => { setFrom(j.from); setTo(j.to); setErrors({}); }} className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-slate-100 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-200">
                      {j.from.code} <ArrowRight className="size-3.5 text-slate-400" /> {j.to.code}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </Card>
        </section>

        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="p-4 md:p-5">
            <SectionTitle>PNR & train status</SectionTitle>
            <Segmented size="sm" label="Status type" value={quick} onChange={(v) => { setQuick(v); setQuickErr(''); setQuickVal(''); }} options={[{ value: 'PNR', label: 'PNR status' }, { value: 'TRAIN', label: 'Running status' }]} />
            <form onSubmit={quickSubmit} noValidate className="mt-3 flex gap-2">
              <div className="flex-1">
                <input value={quickVal} onChange={(e) => { setQuickVal(e.target.value.replace(/\D/g, '').slice(0, quick === 'PNR' ? 10 : 5)); setQuickErr(''); }} inputMode="numeric" aria-label={quick === 'PNR' ? '10-digit PNR number' : '5-digit train number'} aria-invalid={!!quickErr || undefined} placeholder={quick === 'PNR' ? 'Enter 10-digit PNR' : 'Enter 5-digit train no.'} className={clsx('h-11 w-full rounded-xl border px-3.5 font-mono tracking-wider focus:outline-none focus:ring-4', quickErr ? 'border-red-400 focus:ring-red-100' : 'border-slate-300 focus:border-brand-500 focus:ring-brand-100')} />
              </div>
              <Button type="submit" aria-label="Check status"><ArrowRight className="size-5" /></Button>
            </form>
            {quickErr ? <p role="alert" className="mt-1.5 text-sm text-red-600">{quickErr}</p> : <p className="mt-1.5 text-xs text-slate-500">Mock data · try PNR 2451837690 or train 12345</p>}
          </Card>

          <Card className="overflow-hidden">
            <div className="bg-gradient-to-r from-brand-800 to-brand-600 p-4 text-white md:p-5">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-2 text-sm font-medium text-brand-100"><Wallet className="size-4" /> Demo wallet balance</p>
                <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider">Sandbox</span>
              </div>
              <p className="mt-1 text-3xl font-extrabold tabular-nums">{wallet.isPending ? '—' : inr(wallet.data?.balancePaise ?? 0)}</p>
            </div>
            <div className="grid grid-cols-3 divide-x divide-slate-100 text-center">
              {[
                { to: '/wallet?topup=1', label: 'Add money', icon: Plus },
                { to: '/wallet', label: 'Transactions', icon: History },
                { to: '/help#payments', label: 'Pay options', icon: CreditCard },
              ].map(({ to, label, icon: Icon }) => <Link key={label} to={to} className="flex flex-col items-center gap-1 py-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"><Icon className="size-5 text-brand-700" /> {label}</Link>)}
            </div>
          </Card>
        </div>

        <section aria-labelledby="recent-bookings">
          <SectionTitle id="recent-bookings" action={<Link to="/history" className="inline-flex h-9 items-center gap-0.5 text-sm font-semibold text-brand-700">View all <ChevronRight className="size-4" /></Link>}>
            Recent demo bookings
          </SectionTitle>
          {bookings.isPending ? <ListSkeleton rows={2} /> : bookings.isError ? <ErrorState message="Couldn't load your bookings." onRetry={() => void bookings.refetch()} /> : bookings.data.bookings.length === 0 ? (
            <Card><EmptyState icon={<Ticket className="size-7" />} title="No bookings yet" body="Your demo tickets will appear here once you book." action={<Button onClick={() => nav('/unreserved')}>Book a demo ticket</Button>} /></Card>
          ) : <div className="space-y-2.5">{bookings.data.bookings.map((b) => <BookingListItem key={b.id} b={b} />)}</div>}
        </section>

        <section aria-labelledby="help-support">
          <SectionTitle id="help-support">Help & support</SectionTitle>
          <Card className="divide-y divide-slate-100">
            {[
              { to: '/help', icon: HelpCircle, title: 'FAQs & demo guide', body: 'How booking, refunds and the demo wallet work' },
              { to: '/help#contact', icon: MessageSquare, title: 'Contact demo support', body: 'Raise a request in the demo environment' },
              { to: '/profile#install', icon: Smartphone, title: 'Install the app', body: 'Add RailwayOne Pro to your home screen' },
            ].map(({ to, icon: Icon, title, body }) => (
              <Link key={title} to={to} className="flex items-center gap-3 p-4 hover:bg-slate-50">
                <span className="flex size-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700"><Icon className="size-5" /></span>
                <span className="flex-1"><span className="block font-semibold text-slate-900">{title}</span><span className="block text-xs text-slate-500">{body}</span></span>
                <ChevronRight className="size-4 text-slate-300" />
              </Link>
            ))}
          </Card>
          <p className="mt-4 flex items-start gap-2 px-1 text-xs text-slate-500">
            <ShieldAlert className="size-4 shrink-0 text-saffron-600" />
            RailwayOne Pro is an independent demo. It does not connect to railway systems, and nothing booked here is valid for travel.
          </p>
        </section>
      </div>
    </div>
  );
}
