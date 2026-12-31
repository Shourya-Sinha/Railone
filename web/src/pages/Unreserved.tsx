import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { ArrowDownUp, ArrowRight, Check, Info, TrainFront, Users } from 'lucide-react';
import { api, ApiError, isTemporaryApiFailure } from '@/lib/api';
import { useOfflineSync } from '@/hooks/useOfflineSync';
import { addDays, istToday } from '@/lib/date';
import { fmtDay, inr, TRAIN_TYPE_LABEL } from '@/lib/format';
import { addRecentJourney } from '@/lib/recent';
import { MAX_PASSENGERS, validateJourney, validatePassengers } from '@/lib/validation';
import type { Booking, FareQuote, Station, TrainType } from '@/lib/types';
import { PageHeader } from '@/components/PageHeader';
import { StationField } from '@/components/StationPicker';
import { FareBreakdown } from '@/components/FareBreakdown';
import { BkgRouteReference } from '@/components/BkgRouteReference';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Segmented';
import { Counter } from '@/components/ui/Counter';
import { Checkbox } from '@/components/ui/Field';
import { Alert, Skeleton } from '@/components/ui/feedback';

type Step = 'journey' | 'passengers' | 'review';
const STEPS: { key: Step; label: string }[] = [
  { key: 'journey', label: 'Journey' },
  { key: 'passengers', label: 'Passengers' },
  { key: 'review', label: 'Review' },
];

const TRAIN_TYPES: { type: TrainType; label: string; detail: string; price: string }[] = [
  { type: 'ORDINARY', label: 'Ordinary', detail: 'Passenger / MEMU · prototype estimate', price: 'Estimate only' },
  { type: 'EXPRESS', label: 'Mail / Express', detail: 'Prototype category estimate', price: 'Estimate only' },
  { type: 'SUPERFAST', label: 'Superfast', detail: 'Prototype category estimate', price: 'Estimate only' },
];

const BKG_SHORT_ROUTE_DESTINATIONS = new Set(['PNC', 'RJPB', 'PNBE', 'DNR', 'FUT', 'BKP']);
function hasBkgShortRouteReference(from: Station | null, to: Station | null) {
  return !!from && !!to && (
    (from.code === 'BKG' && BKG_SHORT_ROUTE_DESTINATIONS.has(to.code)) ||
    (to.code === 'BKG' && BKG_SHORT_ROUTE_DESTINATIONS.has(from.code))
  );
}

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

function TrainTypePicker({ value, onChange }: { value: TrainType; onChange: (type: TrainType) => void }) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-bold text-slate-800">Train type <span className="text-xs font-normal text-slate-500">(no individual train selection)</span></legend>
      <div role="radiogroup" aria-label="Train type" className="grid gap-2 sm:grid-cols-3">
        {TRAIN_TYPES.map(({ type, label, detail, price }) => {
          const selected = value === type;
          return (
            <button key={type} type="button" role="radio" aria-checked={selected} onClick={() => onChange(type)} className={clsx('min-h-[100px] rounded-2xl border p-3 text-left transition', selected ? 'border-brand-500 bg-brand-50 ring-2 ring-brand-200' : 'border-slate-200 bg-white hover:border-brand-200 hover:bg-slate-50')}>
              <span className="flex items-center justify-between gap-2">
                <span className="text-sm font-extrabold text-slate-900">{label}</span>
                <span className={clsx('flex size-5 shrink-0 items-center justify-center rounded-full border-2', selected ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300')}>{selected && <Check className="size-3" />}</span>
              </span>
              <span className="mt-1 block text-[11px] text-slate-500">{detail}</span>
              <span className="mt-2 block text-xs font-bold text-brand-700">{price}</span>
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-[11px] leading-snug text-slate-500">No individual train selected. This demo only calculates a fare category and does not reserve a service or seat.</p>
    </fieldset>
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
  const [trainType, setTrainType] = useState<TrainType>('ORDINARY');
  const [adults, setAdults] = useState(1);
  const [children, setChildren] = useState(0);
  const [agree, setAgree] = useState(false);
  const [agreeErr, setAgreeErr] = useState('');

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
    placeholderData: (previous) => previous,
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
    setStep('passengers');
  };

  const confirm = () => {
    if (!agree) return setAgreeErr('Please confirm you understand this is a demo ticket');
    create.mutate();
  };

  useEffect(() => { window.scrollTo({ top: 0, behavior: 'smooth' }); }, [step]);

  return (
    <div>
      <PageHeader title="Unreserved E-Ticket" subtitle="General journey · demo booking" appearance="brand" />
      <Stepper step={step} onJump={setStep} />

      {step === 'journey' && (
        <div className="space-y-4">
          {prefill.isError && <Alert tone="warning">One of the stations in the link is not in our sample dataset. Please choose again.</Alert>}
          <Card className="p-4 md:p-6">
            <div className="mb-4 flex gap-1 rounded-2xl bg-slate-100 p-1" aria-label="Ticket mode">
              <span className="flex-1 rounded-xl bg-white px-3 py-2 text-center text-sm font-bold text-brand-700 shadow-sm">Normal journey</span>
              <span className="flex-1 rounded-xl px-3 py-2 text-center text-sm font-medium text-slate-400" aria-label="Season ticket not available in this demo">Season · unavailable</span>
            </div>
            <div className="relative rounded-2xl border border-slate-200">
              <div className="px-3 py-1"><StationField id="from" label="From" value={from} onChange={(s) => { setFrom(s); setErrors({}); }} error={errors.from} excludeCode={to?.code} /></div>
              <div className="mx-3 border-t border-dashed border-slate-200" />
              <div className="px-3 py-1"><StationField id="to" label="To" value={to} onChange={(s) => { setTo(s); setErrors({}); }} error={errors.to} excludeCode={from?.code} /></div>
              <button type="button" onClick={() => { setFrom(to); setTo(from); setErrors({}); }} aria-label="Swap stations" className="absolute right-4 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200 bg-white text-brand-700 shadow-md transition hover:bg-brand-50">
                <ArrowDownUp className="size-5" />
              </button>
            </div>
            <fieldset className="mt-5">
              <legend className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">Journey date</legend>
              <div className="flex gap-2">
                <Chip active={date === today} onClick={() => setDate(today)}>Today · {fmtDay(today)}</Chip>
                <Chip active={date === addDays(today, 1)} onClick={() => setDate(addDays(today, 1))}>Tomorrow</Chip>
              </div>
              {errors.date && <p role="alert" className="mt-1.5 text-sm text-red-600">{errors.date}</p>}
            </fieldset>
            <Button size="lg" variant="primary" block className="mt-6" onClick={goPassengers} icon={<TrainFront className="size-5" />}>Proceed to book</Button>
          </Card>
          <Alert tone="info" title="No individual train is selected">
            This demo estimates a fare category only; it does not select a specific service or reserve a seat. Choose Ordinary, Mail/Express or Superfast on the next step.
          </Alert>
        </div>
      )}

      {step === 'passengers' && from && to && (
        <div className="space-y-4">
          <Card className="overflow-hidden">
            <div className="flex items-center gap-3 bg-brand-50 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-extrabold text-slate-900">{from.code} <ArrowRight className="inline size-4 text-brand-500" /> {to.code}</p>
                <p className="truncate text-xs text-slate-500">{from.name} → {to.name} · {fmtDay(date)}</p>
              </div>
              <Button size="sm" variant="secondary" onClick={() => setStep('journey')}>Modify</Button>
            </div>
            <div className="p-4 md:p-5">
              <TrainTypePicker value={trainType} onChange={setTrainType} />
            </div>
          </Card>

          <Card className="p-4 md:p-5">
            <h2 className="flex items-center gap-2 font-bold"><Users className="size-5 text-brand-700" /> Passengers</h2>
            <p className="text-xs text-slate-500">Up to {MAX_PASSENGERS} passengers per demo ticket · Second class (II)</p>
            <div className="mt-2 divide-y divide-slate-100">
              <Counter label="Adult" description="12 years and above" value={adults} onChange={setAdults} min={0} max={MAX_PASSENGERS} disableInc={adults + children >= MAX_PASSENGERS} />
              <Counter label="Child" description="5–11 years · half base fare" value={children} onChange={setChildren} min={0} max={MAX_PASSENGERS} disableInc={adults + children >= MAX_PASSENGERS} />
            </div>
            {paxError && <p role="alert" className="mt-2 text-sm text-red-600">{paxError}</p>}
            <p className="mt-3 flex items-start gap-1.5 rounded-xl bg-slate-50 p-3 text-xs text-slate-500"><Info className="mt-px size-3.5 shrink-0" /> Children under 5 travel free and don’t need a ticket in this demo. Senior-citizen concessions are not offered.</p>
          </Card>

          <Card className="p-4 md:p-5">
            <h2 className="mb-3 font-bold">Fare summary</h2>
            {paxError ? <p className="text-sm text-slate-500">Fix passenger details to see the fare.</p> : quote.isPending ? (
              <div className="space-y-2"><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-2/3" /><Skeleton className="h-7 w-1/2" /></div>
            ) : quote.isError ? <Alert tone="error">{(quote.error as Error).message}</Alert> : (
              <>
                <div className={clsx(quote.isFetching && 'opacity-60 transition')}><FareBreakdown quote={quote.data.quote} /></div>
                {(!online || !onlineAuthenticated) && <Alert tone="warning">This cached estimate is not an approved fare for a pending draft. The server will validate the route and calculate the fare after sync; payment stays unavailable until acceptance.</Alert>}
              </>
            )}
          </Card>
          {hasBkgShortRouteReference(from, to) && <BkgRouteReference />}
          <div className="sticky bottom-20 z-10 md:static">
            <Button size="lg" variant="primary" block disabled={!!paxError || (!quote.data && !quoteUnavailable)} onClick={() => setStep('review')} className="shadow-raised md:shadow-none">{quote.data ? 'Review booking' : 'Continue offline without fare'}</Button>
          </div>
        </div>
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
  );
}
