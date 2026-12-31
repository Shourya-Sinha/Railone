import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { ArrowDownUp, ArrowLeft, ArrowRight, Check, ChevronDown, Info, Ticket, X } from 'lucide-react';
import { api, ApiError, isTemporaryApiFailure } from '@/lib/api';
import { useOfflineSync } from '@/hooks/useOfflineSync';
import { istToday } from '@/lib/date';
import { fmtDay, inr, TRAIN_TYPE_LABEL } from '@/lib/format';
import { addRecentJourney, getRecentJourneys, type RecentJourney } from '@/lib/recent';
import { MAX_PASSENGERS, validateJourney, validatePassengers } from '@/lib/validation';
import type { Booking, FareQuote, Station, TrainType } from '@/lib/types';
import { StationField } from '@/components/StationPicker';
import { FareBreakdown } from '@/components/FareBreakdown';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Field';
import { Alert } from '@/components/ui/feedback';

type Step = 'journey' | 'passengers' | 'review';
const STEPS: { key: Step; label: string }[] = [
  { key: 'journey', label: 'Journey' },
  { key: 'passengers', label: 'Passengers' },
  { key: 'review', label: 'Review' },
];

function Stepper({ step, onJump }: { step: Step; onJump: (s: Step) => void }) {
  const idx = STEPS.findIndex((s) => s.key === step);
  return (
    <ol className="no-print mb-5 flex items-center gap-1" aria-label="Booking steps">
      {STEPS.map((s, i) => (
        <li key={s.key} className="flex flex-1 items-center gap-1">
          <button type="button" disabled={i > idx} onClick={() => onJump(s.key)} aria-current={i === idx ? 'step' : undefined} className="flex min-w-0 flex-1 flex-col items-center gap-1 disabled:cursor-default">
            <span className={clsx('flex size-8 items-center justify-center rounded-full text-sm font-bold transition', i < idx ? 'bg-emerald-600 text-white' : i === idx ? 'bg-brand-600 text-white ring-4 ring-brand-100' : 'bg-slate-200 text-slate-500')}>
              {i < idx ? <Check className="size-4" /> : i + 1}
            </span>
            <span className={clsx('truncate text-[11px] font-semibold', i === idx ? 'text-brand-800' : 'text-slate-500')}>{s.label}</span>
          </button>
          {i < STEPS.length - 1 && <span className={clsx('mb-5 h-0.5 flex-1 rounded', i < idx ? 'bg-emerald-500' : 'bg-slate-200')} />}
        </li>
      ))}
    </ol>
  );
}

function WarningTriangle() {
  return (
    <svg aria-hidden viewBox="0 0 72 72" className="size-[72px]">
      <path d="M29.3 8.1a7.7 7.7 0 0 1 13.4 0l25 43.4A7.7 7.7 0 0 1 61 63H11a7.7 7.7 0 0 1-6.7-11.5l25-43.4Z" fill="#E64146" />
      <path d="M36 23v19" stroke="white" strokeWidth="5" strokeLinecap="round" />
      <circle cx="36" cy="52" r="3" fill="white" />
    </svg>
  );
}

function ReturnTicketWarning({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 px-6" role="alertdialog" aria-modal="true" aria-label="Return ticket restriction">
      <div className="flex min-h-[272px] w-full max-w-[315px] flex-col items-center justify-center rounded-[28px] bg-[#f2edf7] px-7 py-6 text-center shadow-2xl">
        <WarningTriangle />
        <p className="mt-5 text-[17px] leading-[1.4] text-[#17151a]">Return ticket allowed only for suburban routes</p>
        <button type="button" onClick={onClose} className="mt-7 flex h-[52px] w-[158px] items-center justify-center rounded-full bg-[#0867f5] text-[16px] font-medium tracking-wide text-white">OK</button>
      </div>
    </div>
  );
}

function OtherTrainTypeSheet({ open, onClose, onSelect }: { open: boolean; onClose: () => void; onSelect: () => void }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center">
      <button type="button" aria-label="Close other train types" onClick={onClose} className="absolute inset-0 bg-black/40" />
      <section role="dialog" aria-modal="true" aria-label="Other train types" className="relative w-full max-w-[592px] rounded-t-[24px] bg-white px-5 pb-7 pt-3 shadow-2xl">
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-[#d8d8d8]" />
        <h2 className="mb-4 text-[15px] font-bold text-[#142c5d]">Other train types</h2>
        <button type="button" onClick={onSelect} className="flex h-12 w-full items-center justify-between rounded-xl border border-[#dce8eb] px-4 text-left text-[14px] font-bold tracking-wide text-[#152238]">
          SUPERFAST <ArrowRight className="size-4 text-[#0867f5]" />
        </button>
      </section>
    </div>
  );
}

function PassengerCounter({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (value: number) => void }) {
  return (
    <div className="flex h-[68px] items-center justify-between rounded-[10px] border border-[#d9e9eb] px-5">
      <span className="text-[15px] font-bold text-[#858a8e]">{label}</span>
      <span className="flex items-center gap-3">
        <button type="button" aria-label={`Decrease ${label}`} disabled={value <= min} onClick={() => onChange(value - 1)} className="flex size-8 items-center justify-center text-[26px] font-medium leading-none text-[#0867f5] disabled:opacity-35">−</button>
        <span className="flex h-[32px] min-w-[38px] items-center justify-center rounded-full bg-[#0867f5] px-2 text-[13px] font-semibold text-white">{value}</span>
        <button type="button" aria-label={`Increase ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)} className="flex size-8 items-center justify-center text-[25px] font-medium leading-none text-[#0867f5] disabled:opacity-35">+</button>
      </span>
    </div>
  );
}

export default function UnreservedPage() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const { online, onlineAuthenticated, submit } = useOfflineSync();
  const today = istToday();
  const [step, setStep] = useState<Step>('journey');
  const [from, setFrom] = useState<Station | null>(null);
  const [to, setTo] = useState<Station | null>(null);
  const [date, setDate] = useState(today);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [recentJourneys, setRecentJourneys] = useState<RecentJourney[]>([]);
  const [boardingMode, setBoardingMode] = useState<'outside' | 'at-station'>('outside');
  const [trainType, setTrainType] = useState<TrainType>('EXPRESS');
  const [adults, setAdults] = useState(1);
  const [children, setChildren] = useState(0);
  const [concessionOpted, setConcessionOpted] = useState(false);
  const [agree, setAgree] = useState(false);
  const [agreeErr, setAgreeErr] = useState('');
  const [otherTrainTypesOpen, setOtherTrainTypesOpen] = useState(false);
  const [returnWarningOpen, setReturnWarningOpen] = useState(false);
  const [fareBreakdownOpen, setFareBreakdownOpen] = useState(false);

  useEffect(() => { setRecentJourneys(getRecentJourneys()); }, []);
  useEffect(() => {
    if (!from || !to || from.code === to.code) return;
    addRecentJourney({ from, to });
    setRecentJourneys(getRecentJourneys());
  }, [from, to]);

  // Prefill from the home quick-search or a recent journey link.
  const qFrom = params.get('from');
  const qTo = params.get('to');
  const qDate = params.get('date');
  const prefill = useQuery({
    queryKey: ['prefill', qFrom, qTo],
    enabled: !!(qFrom && qTo),
    queryFn: async () => {
      const [a, b] = await Promise.all([api<{ station: Station }>(`/stations/${qFrom}`), api<{ station: Station }>(`/stations/${qTo}`)]);
      return { from: a.station, to: b.station };
    },
    retry: false,
  });
  useEffect(() => {
    if (!prefill.data) return;
    setFrom(prefill.data.from);
    setTo(prefill.data.to);
    const proposed = qDate && validateJourney({ from: prefill.data.from, to: prefill.data.to, date: qDate, today }).date === undefined ? qDate : today;
    setDate(proposed);
    if (Object.keys(validateJourney({ from: prefill.data.from, to: prefill.data.to, date: proposed, today })).length === 0) setStep('passengers');
  }, [prefill.data, qDate, today]);

  const paxError = validatePassengers(adults, children);
  const quote = useQuery({
    queryKey: ['quote', from?.code, to?.code, date, trainType, adults, children],
    enabled: (step === 'passengers' || step === 'review') && !!from && !!to && !paxError,
    queryFn: () => api<{ quote: FareQuote }>('/fares/quote', { body: { type: 'UNRESERVED', from: from!.code, to: to!.code, journeyDate: date, trainType, adults, children } }),
  });
  const quoteUnavailable = !quote.data && (!online || (quote.isError && isTemporaryApiFailure(quote.error)));

  const create = useMutation({
    mutationFn: () => submit<{ booking: Booking }>('BOOKING_UNRESERVED', { from: from!.code, to: to!.code, journeyDate: date, trainType, adults, children }),
    onSuccess: (result) => { if (result.state === 'SYNCED') nav(`/checkout/${result.data.booking.id}`); },
  });

  const goPassengers = () => {
    const journeyErrors = validateJourney({ from, to, date, today });
    setErrors(journeyErrors as Record<string, string>);
    if (Object.keys(journeyErrors).length) return;
    addRecentJourney({ from: from!, to: to! });
    setRecentJourneys(getRecentJourneys());
    setStep('passengers');
  };

  const selectTrainType = (type: TrainType) => {
    setTrainType(type);
    setFareBreakdownOpen(false);
  };

  const continueToReview = () => {
    if (paxError || (!quote.data && !quoteUnavailable)) return;
    setStep('review');
  };

  const checkUpcomingTrains = () => {
    const query = from && to ? `?from=${encodeURIComponent(from.code)}&to=${encodeURIComponent(to.code)}&date=${encodeURIComponent(date)}` : '';
    nav(`/reserved${query}`);
  };

  const selectRecentJourney = (journey: RecentJourney) => {
    setFrom(journey.from);
    setTo(journey.to);
    setDate(today);
    setErrors({});
  };

  const confirm = () => {
    if (!agree) return setAgreeErr('Please confirm you understand this is a demo ticket');
    create.mutate();
  };

  useEffect(() => { window.scrollTo({ top: 0, behavior: 'smooth' }); }, [step]);

  return (
    <div className={clsx('-mx-4 min-h-dvh md:-mx-8', step === 'passengers' ? 'bg-white' : 'bg-[#f5f5f5]')}>
      {step === 'passengers' ? (
        <header className="no-print sticky top-0 z-20 h-[104px] bg-[#0867f5] text-white">
          <div className="mx-auto flex h-full max-w-[592px] items-center gap-5 px-4">
            <button type="button" onClick={() => setStep('journey')} aria-label="Back to journey selection" className="flex size-12 shrink-0 items-center justify-center rounded-full border border-white/60 text-white transition hover:bg-white/10">
              <ArrowLeft className="size-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-[20px] font-extrabold tracking-tight">Unreserved Journey</h1>
              <p className="text-[13px] text-white/85">E-Ticket</p>
            </div>
          </div>
        </header>
      ) : (
        <header className="no-print sticky top-0 z-20 flex h-[80px] items-center justify-center bg-white px-4">
          <h1 className="truncate text-center text-[18px] font-extrabold tracking-tight text-[#142c5d]">Unreserved E-Ticket</h1>
          <button type="button" onClick={() => nav('/')} aria-label="Close Unreserved E-Ticket" className="absolute right-4 flex size-10 items-center justify-center rounded-full border-2 border-[#d6edf2] text-[#1267b7] transition hover:bg-sky-50">
            <X className="size-5" />
          </button>
        </header>
      )}

      {step === 'passengers' && from && to && <div className="h-[70px] bg-[#eff9fb]">
        <div className="mx-auto flex h-full max-w-[592px] items-center justify-between px-4">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-bold tracking-wide text-[#152238]">{from.name.toLocaleUpperCase()}</p>
            <p className="text-[13px] text-[#30363b]">{from.code}</p>
          </div>
          <ArrowRight className="mx-5 size-5 shrink-0 text-[#b4b9bc]" aria-hidden />
          <div className="min-w-0 flex-1 text-right">
            <p className="truncate text-[15px] font-bold tracking-wide text-[#152238]">{to.name.toLocaleUpperCase()}</p>
            <p className="text-[13px] text-[#30363b]">{to.code}</p>
          </div>
        </div>
      </div>}

      <div className={clsx('mx-auto max-w-[592px] px-4', step === 'passengers' ? 'pb-0 pt-4' : 'pb-10 pt-4')}>
        {step === 'review' && <Stepper step={step} onJump={setStep} />}

        {step === 'journey' && (
          <div>
            {prefill.isError && <Alert tone="warning">One of the stations in the link is not in our sample dataset. Please choose again.</Alert>}
            <div className="flex min-h-[462px] flex-col justify-between rounded-[32px] border border-[#dedede] bg-white p-4">
              <div>
                <div className="grid h-12 grid-cols-2 gap-1 rounded-[14px] bg-[#ededed] p-1" aria-label="Ticket mode">
                  <span className="flex items-center justify-center rounded-[11px] bg-white text-[14px] font-bold text-[#246aa9] shadow-sm">Normal</span>
                  <span className="flex items-center justify-center rounded-[11px] text-[14px] font-semibold text-[#303236]" aria-label="Season ticket not available in this demo">Season</span>
                </div>

                <div className="mt-5 grid grid-cols-2 gap-2">
                  {([
                    { key: 'outside', label: 'Outside Station' },
                    { key: 'at-station', label: 'At Station' },
                  ] as const).map(({ key, label }) => {
                    const active = boardingMode === key;
                    return (
                      <button key={key} type="button" aria-pressed={active} onClick={() => setBoardingMode(key)} className={clsx('flex h-11 items-center justify-center gap-2 rounded-full border px-2 text-[12px] font-medium transition', active ? 'border-brand-600 bg-brand-600 text-white' : 'border-[#d2d2d2] bg-white text-[#82858a]')}>
                        <span className="truncate">{label}</span><Info className={clsx('size-4 shrink-0', active ? 'text-white/90' : 'text-[#c5c8cb')} aria-hidden />
                      </button>
                    );
                  })}
                </div>

                <div className="relative mt-6">
                  <div className="border-b border-[#e2e3e5] pr-14">
                    <StationField id="from" label="From" value={from} placeholder="Source" appearance="unreserved" onChange={(s) => { setFrom(s); setErrors({}); }} error={errors.from} excludeCode={to?.code} />
                  </div>
                  <div className="pr-14">
                    <StationField id="to" label="To" value={to} placeholder="Destination" appearance="unreserved" onChange={(s) => { setTo(s); setErrors({}); }} error={errors.to} excludeCode={from?.code} />
                  </div>
                  <button type="button" onClick={() => { setFrom(to); setTo(from); setErrors({}); }} aria-label="Swap stations" className="absolute right-0 top-1/2 flex size-14 -translate-y-1/2 items-center justify-center rounded-full bg-[#c7defa] text-[#1265b6] transition hover:bg-[#b6d4f8]">
                    <ArrowDownUp className="size-6" />
                  </button>
                </div>
              </div>

              <div className="mt-8 grid gap-2.5">
                <button type="button" onClick={goPassengers} className="flex h-[50px] w-full items-center justify-center rounded-full bg-[#0867f5] text-[15px] font-medium tracking-wide text-white transition hover:bg-blue-700">
                  Proceed To Book
                </button>
                <button type="button" onClick={checkUpcomingTrains} className="flex h-[50px] w-full items-center justify-center rounded-full border border-[#176bb0] bg-white text-[15px] font-medium tracking-wide text-[#286ca8] transition hover:bg-blue-50">
                  Check Upcoming Trains
                </button>
              </div>
            </div>

            <section className="mt-10" aria-labelledby="recent-searches">
              <h2 id="recent-searches" className="mb-3 text-[16px] font-extrabold text-[#142c5d]">Recent Searches</h2>
              {recentJourneys.length > 0 && (
                <div className="flex gap-3 overflow-x-auto pb-1">
                  {recentJourneys.map((journey) => (
                    <button key={`${journey.from.code}-${journey.to.code}`} type="button" onClick={() => selectRecentJourney(journey)} aria-label={`Use recent route ${journey.from.name} to ${journey.to.name}`} className="flex h-[94px] w-[160px] shrink-0 flex-col items-center justify-between rounded-xl bg-[#dceaff] px-3 py-2.5 text-center text-[11px] tracking-wide text-[#263c5c] transition hover:bg-[#d1e3ff]">
                      <span className="max-w-full truncate">{journey.from.name.toLocaleUpperCase()}, {journey.from.code}</span>
                      <ArrowDownUp className="size-4 text-[#4a8ac8]" aria-hidden />
                      <span className="max-w-full truncate">{journey.to.name.toLocaleUpperCase()}, {journey.to.code}</span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

      {step === 'passengers' && from && to && (
        <main className="pb-10">
          <div className="space-y-5">
            <section aria-labelledby="train-type-title">
              <h2 id="train-type-title" className="mb-3 text-[15px] font-medium text-[#4c5054]">Train Type</h2>
              <div role="radiogroup" aria-label="Train Type" className="grid grid-cols-3 gap-2.5">
                <button type="button" role="radio" aria-checked={trainType === 'EXPRESS'} onClick={() => selectTrainType('EXPRESS')} className={clsx('flex h-[54px] items-center justify-center rounded-full border px-2 text-[12px] font-semibold tracking-wide transition', trainType === 'EXPRESS' ? 'border-[#0867f5] bg-[#0867f5] text-white' : 'border-[#d7d7d7] bg-white text-[#7b7e82]')}>
                  MAIL/EXP
                </button>
                <button type="button" role="radio" aria-checked={trainType === 'ORDINARY'} onClick={() => selectTrainType('ORDINARY')} className={clsx('flex h-[54px] items-center justify-center rounded-full border px-2 text-[12px] font-semibold tracking-wide transition', trainType === 'ORDINARY' ? 'border-[#0867f5] bg-[#0867f5] text-white' : 'border-[#d7d7d7] bg-white text-[#7b7e82]')}>
                  ORDINARY
                </button>
                <button type="button" aria-label={trainType === 'SUPERFAST' ? 'SUPERFAST, open other train types' : 'Others'} aria-pressed={trainType === 'SUPERFAST'} onClick={() => setOtherTrainTypesOpen(true)} className={clsx('flex h-[54px] items-center justify-center gap-2 rounded-full border px-2 text-[12px] font-semibold tracking-wide transition', trainType === 'SUPERFAST' ? 'border-[#0867f5] bg-[#0867f5] text-white' : 'border-[#d7d7d7] bg-white text-[#7b7e82]')}>
                  {trainType === 'SUPERFAST' ? 'SUPERFAST' : 'OTHERS'} <ChevronDown className="size-4" />
                </button>
              </div>
            </section>

            <section aria-labelledby="ticket-type-title">
              <h2 id="ticket-type-title" className="mb-3 text-[15px] font-medium text-[#4c5054]">Ticket Type</h2>
              <div className="flex gap-3">
                <button type="button" aria-pressed="true" className="flex h-[48px] min-w-[132px] items-center justify-center rounded-full bg-[#0867f5] px-5 text-[13px] font-semibold tracking-wide text-white">JOURNEY</button>
                {trainType === 'ORDINARY' && <button type="button" onClick={() => setReturnWarningOpen(true)} className="flex h-[48px] min-w-[132px] items-center justify-center rounded-full border border-[#d7d7d7] bg-white px-5 text-[13px] font-semibold tracking-wide text-[#50565b]">RETURN</button>}
              </div>
            </section>

            <div className="space-y-3" aria-label="Passenger counts">
              <PassengerCounter label="Adult" value={adults} min={1} max={MAX_PASSENGERS - children} onChange={setAdults} />
              <PassengerCounter label="Child" value={children} min={0} max={MAX_PASSENGERS - adults} onChange={setChildren} />
              <p className="text-[13px] text-[#858a8e]">Aged between 5 and 12 years on the day of travel</p>
              {paxError && <p role="alert" className="text-sm text-red-600">{paxError}</p>}
            </div>

            <section aria-labelledby="class-title">
              <h2 id="class-title" className="mb-3 text-[15px] font-medium text-[#4c5054]">Class</h2>
              <span className="inline-flex h-[44px] items-center justify-center rounded-full bg-[#0867f5] px-5 text-[13px] font-semibold tracking-wide text-white">SECOND</span>
            </section>

            <label className="flex min-h-[42px] cursor-pointer items-center gap-2.5 text-[15px] text-[#777d82]">
              <input type="checkbox" checked={concessionOpted} onChange={(event) => setConcessionOpted(event.target.checked)} aria-label="Avail Concession" className="size-5 accent-[#0867f5]" />
              Avail Concession
            </label>
            {concessionOpted && <p className="-mt-3 text-[11px] text-slate-500">Concessions are not applied to this prototype fare.</p>}

            <section aria-label="Fare" className="-mx-4 bg-[#eff9fb] px-4 py-3">
              <div className="flex min-h-[64px] items-center gap-3">
                <Ticket className="size-8 shrink-0 text-[#0867f5]" aria-hidden />
                <h2 className="flex-1 text-[21px] font-extrabold text-[#142c5d]">Fare</h2>
                <div className="flex flex-col items-end gap-1">
                  <span aria-live="polite" className="min-h-6 text-[18px] font-extrabold tabular-nums text-[#343b43]">{quote.data ? inr(quote.data.quote.totalPaise) : quote.isFetching ? '…' : '—'}</span>
                  <button type="button" onClick={() => setFareBreakdownOpen((open) => !open)} aria-expanded={fareBreakdownOpen} className="rounded-full border border-[#8b969d] px-3 py-1 text-[11px] leading-none text-[#68747a] transition hover:bg-white">Fare Breakup</button>
                </div>
              </div>
              {fareBreakdownOpen && <div className="border-t border-[#d9e9eb] pt-3">{quote.data ? <FareBreakdown quote={quote.data.quote} /> : quote.isFetching ? <p role="status" className="text-sm text-slate-500">Calculating fare…</p> : quoteUnavailable ? <p className="text-sm text-slate-500">Fare details will be checked when this draft syncs.</p> : <p role="alert" className="text-sm text-red-600">{quote.isError ? (quote.error as Error).message : 'Fare breakdown is unavailable.'}</p>}</div>}
              {quote.isError && !quoteUnavailable && !fareBreakdownOpen && <p role="alert" className="px-11 pb-1 text-xs text-red-600">{(quote.error as Error).message}</p>}
              {quoteUnavailable && !quote.data && !fareBreakdownOpen && <p className="px-11 pb-1 text-xs text-slate-500">The server will validate the fare when the pending draft syncs.</p>}
            </section>

            <p className="px-1 text-[13px] leading-relaxed text-[#30363b]">By proceeding further you agree to our <a href="#terms" onClick={(event) => event.preventDefault()} className="font-semibold text-[#236da8] underline">Terms &amp; Conditions</a></p>
            <button type="button" disabled={!!paxError || (!quote.data && !quoteUnavailable)} onClick={continueToReview} className="flex h-[58px] w-full items-center justify-center rounded-full bg-[#0867f5] text-[18px] font-medium text-white shadow-sm transition hover:bg-[#005ce0] disabled:cursor-not-allowed disabled:opacity-50">Book Now</button>
          </div>
        </main>
      )}

      {step === 'review' && from && to && (quote.data || quoteUnavailable) && (
        <div className="space-y-4">
          <Card className="overflow-hidden">
            <div className="bg-brand-50 px-4 py-3 text-sm font-semibold text-brand-900 md:px-5">Confirm your demo journey</div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-4 p-4 md:p-5">
              <div className="col-span-2">
                <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Route</dt>
                <dd className="mt-0.5 text-lg font-extrabold">{from.code} <ArrowRight className="inline size-4 text-slate-400" /> {to.code}</dd>
                <dd className="text-xs text-slate-500">{from.name} → {to.name}{quote.data ? ` · ~${quote.data.quote.distanceKm} km estimate, not rail mileage` : ' · final fare will be calculated by the server after sync'}</dd>
              </div>
              <div><dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Ticket type</dt><dd className="mt-0.5 font-semibold">Unreserved · II</dd></div>
              <div><dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Journey date</dt><dd className="mt-0.5 font-semibold">{fmtDay(date)}</dd></div>
              <div><dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Train type</dt><dd className="mt-0.5 font-semibold">{TRAIN_TYPE_LABEL[trainType]}</dd><dd className="text-[11px] text-slate-500">No individual train selected</dd></div>
              <div><dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Passengers</dt><dd className="mt-0.5 font-semibold">{adults} Adult{adults !== 1 && 's'}{children > 0 && `, ${children} Child${children > 1 ? 'ren' : ''}`}</dd></div>
            </dl>
            {quote.data ? <div className="border-t border-slate-100 p-4 md:p-5"><FareBreakdown quote={quote.data.quote} />{(!online || !onlineAuthenticated) && <Alert tone="warning">This cached estimate is not an approved fare for a pending draft. The server will calculate the fare after sync, before payment.</Alert>}</div> : <div className="border-t border-slate-100 p-4 md:p-5"><Alert tone="warning">No fare quote is available. The server must accept this Pending sync draft and calculate the amount before online payment. This draft is not a ticket.</Alert></div>}
          </Card>
          <Card className="p-4">
            <p className="font-bold text-slate-800">Demo acknowledgement</p>
            <p className="mt-1 text-sm text-slate-600">The fare and geographic distance are illustrative; this booking does not select a specific service or reserve a seat.</p>
            <div className="mt-3"><Checkbox checked={agree} onChange={(v) => { setAgree(v); setAgreeErr(''); }} error={agreeErr}>I understand this prototype creates a simulated journey booking.</Checkbox></div>
          </Card>
          {create.isError && <Alert tone="error" title="Couldn't create booking">{(create.error as ApiError).message}</Alert>}
          {create.data?.state === 'PENDING' && <Alert tone="warning" title="Pending sync draft saved">This is not a ticket or confirmed booking. The server must accept it before payment is available online.</Alert>}
          <div className="sticky bottom-20 z-10 md:static">
            <Button size="lg" variant="primary" block loading={create.isPending} onClick={confirm} className="shadow-raised md:shadow-none">
              {!online || !onlineAuthenticated ? 'Save Pending sync draft' : quote.data ? `Confirm & continue to payment ${inr(quote.data.quote.totalPaise)}` : 'Save Pending sync draft'}
            </Button>
          </div>
        </div>
      )}

      {step === 'review' && (!from || !to || (!quote.data && !quoteUnavailable)) && (
        <Card className="p-4"><p className="text-sm font-semibold text-slate-700">Journey details are missing. Return to the journey step to choose a route.</p><Button className="mt-3" onClick={() => setStep('journey')}>Edit journey</Button></Card>
      )}
      </div>
      <OtherTrainTypeSheet open={otherTrainTypesOpen} onClose={() => setOtherTrainTypesOpen(false)} onSelect={() => { selectTrainType('SUPERFAST'); setOtherTrainTypesOpen(false); }} />
      <ReturnTicketWarning open={returnWarningOpen} onClose={() => setReturnWarningOpen(false)} />
    </div>
  );
}
