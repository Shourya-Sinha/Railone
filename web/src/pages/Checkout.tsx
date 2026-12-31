import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { ArrowLeft, ArrowRight, ArrowUpRight, CheckCircle2, ChevronDown, ChevronRight, CreditCard, Loader2, ShieldCheck, Timer, TrainFront, Zap } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { fmtDay, fmtDateTime, inr } from '@/lib/format';
import type { BookingDetailsResponse, PaymentInput, PaymentMethod } from '@/lib/types';
import { useAuth } from '@/hooks/useAuth';
import { PageHeader } from '@/components/PageHeader';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Sheet } from '@/components/ui/Sheet';
import { TextField } from '@/components/ui/Field';
import { buildPayment } from '@/components/PaymentMethods';
import { Alert, ErrorState, Skeleton } from '@/components/ui/feedback';

function useCountdown(until?: string | null) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!until) return null;
  return Math.max(0, Math.floor((new Date(until).getTime() - now) / 1000));
}

const METHODS: { value: PaymentMethod; label: string }[] = [
  { value: 'WALLET', label: 'R-Wallet' },
  { value: 'DEMO_UPI', label: 'UPI' },
  { value: 'DEMO_CARD', label: 'Other Payment Methods' },
];

export default function CheckoutPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const { user, refresh } = useAuth();
  const [method, setMethod] = useState<PaymentMethod | null>(null);
  const [upi, setUpi] = useState('');
  const [card, setCard] = useState({ number: '', expiry: '', cvv: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [instrumentSheet, setInstrumentSheet] = useState<'upi' | 'card' | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [processing, setProcessing] = useState(false);

  const booking = useQuery({ queryKey: ['booking', id], queryFn: () => api<BookingDetailsResponse>(`/bookings/${id}`) });
  const wallet = useQuery({ queryKey: ['wallet', 'summary'], queryFn: () => api<{ balancePaise: number }>('/wallet?pageSize=1') });
  const b = booking.data?.booking;
  const left = useCountdown(b?.holdExpiresAt);
  const walletPaise = wallet.data?.balancePaise ?? user?.walletBalancePaise ?? 0;

  const pay = useMutation({
    mutationFn: async (payment: PaymentInput) => {
      setProcessing(true);
      await new Promise((r) => setTimeout(r, 1100)); // simulated gateway latency
      return api<BookingDetailsResponse & { txnRef: string }>(`/bookings/${id}/pay`, { body: payment });
    },
    onSettled: () => setProcessing(false),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ['bookings'] });
      qc.invalidateQueries({ queryKey: ['wallet'] });
      qc.setQueryData(['booking', id], { booking: r.booking, payment: r.payment ?? null });
      refresh();
      nav(`/tickets/${id}?new=1`, { replace: true });
    },
    onError: (e) => {
      qc.invalidateQueries({ queryKey: ['wallet'] });
      if (e instanceof ApiError && e.fieldErrors.payment) {
        setErrors({ [method === 'DEMO_UPI' ? 'upi' : 'cardNumber']: e.fieldErrors.payment });
      }
      void booking.refetch();
    },
  });

  const discountPaise = b?.type === 'UNRESERVED' && method && method !== 'WALLET'
    ? Math.round(b.totalPaise * 3 / 100)
    : 0;
  const payablePaise = Math.max(0, (b?.totalPaise ?? 0) - discountPaise);
  const payable = inr(payablePaise, { decimals: discountPaise > 0 });
  const mm = left != null ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : '';

  const continuePayment = () => {
    if (!method) return;
    setErrors({});
    pay.reset();
    if (method === 'WALLET') {
      pay.mutate({ method });
    } else {
      setInstrumentSheet(method === 'DEMO_UPI' ? 'upi' : 'card');
    }
  };

  const submitInstrument = () => {
    if (!method || method === 'WALLET') return;
    const { payment, errors: validation } = buildPayment(method, upi, card);
    setErrors(validation);
    if (!payment) return;
    setInstrumentSheet(null);
    pay.mutate(payment);
  };

  const selectMethod = (next: PaymentMethod) => {
    setMethod(next);
    setErrors({});
    pay.reset();
  };

  if (booking.isPending) return (<div><PageHeader title="Make Payment" appearance="brand" /><Skeleton className="h-40 w-full rounded-2xl" /><Skeleton className="mt-4 h-64 w-full rounded-2xl" /></div>);
  if (booking.isError || !b) return (<div><PageHeader title="Make Payment" appearance="brand" /><ErrorState title="Booking not found" message={(booking.error as Error)?.message} /></div>);

  if (b.status !== 'PENDING_PAYMENT') {
    return (
      <div>
        <PageHeader title="Make Payment" appearance="brand" />
        <Card className="p-6 text-center">
          {b.status === 'CONFIRMED' ? <CheckCircle2 className="mx-auto size-12 text-emerald-600" /> : <Timer className="mx-auto size-12 text-slate-400" />}
          <h2 className="mt-3 text-lg font-bold">{b.status === 'CONFIRMED' ? 'Already paid' : b.status === 'EXPIRED' ? 'Payment window expired' : 'Booking not payable'}</h2>
          <p className="mt-1 text-sm text-slate-500">{b.status === 'EXPIRED' ? 'Unpaid demo bookings are released after 15 minutes. Please book again.' : `Status: ${b.status}`}</p>
          <div className="mt-5 flex justify-center gap-2">
            {b.status === 'CONFIRMED' ? <Button onClick={() => nav(`/tickets/${b.id}`)}>View ticket</Button> : <Button onClick={() => nav(b.type === 'PLATFORM' ? '/platform' : '/unreserved')}>Book again</Button>}
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="-mx-4 min-h-dvh bg-[#fff8fc] md:-mx-8">
      <header className="bg-[#0867f5] px-4 pb-7 pt-[62px] text-white">
        <div className="mx-auto max-w-[592px]">
          <div className="flex h-[66px] items-center gap-5">
            <button type="button" onClick={() => (window.history.length > 1 ? nav(-1) : nav('/unreserved'))} aria-label="Back to booking" className="flex size-[58px] shrink-0 items-center justify-center rounded-full border border-white/75 text-white transition hover:bg-white/10">
              <ArrowLeft className="size-6" />
            </button>
            <h1 className="text-[25px] font-semibold tracking-tight">Make Payment</h1>
          </div>

          <section aria-label="Trip and payment summary" className="mt-11 rounded-[16px] bg-white px-4 py-3.5 text-[#142c5d] shadow-sm">
            <div className="flex min-h-[62px] items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-[18px] font-extrabold tracking-wide">
                  {b.source.code} <ArrowRight className="mx-1 inline size-5 text-[#a5abb1]" aria-hidden /> {b.destination?.code ?? 'Platform'}
                </p>
                {discountPaise > 0 && <p className="mt-1.5 flex items-center gap-1.5 text-[13px] font-semibold text-[#3575b3]">
                  <span className="flex size-[21px] items-center justify-center rounded-full bg-[#0867f5] text-white"><Zap className="size-3.5" fill="currentColor" /></span>
                  Discount Applied: 3%
                </p>}
              </div>
              <div className="shrink-0 text-right">
                <p className="text-[20px] font-extrabold tabular-nums">Pay {payable}</p>
                <button type="button" aria-expanded={reviewOpen} aria-controls="checkout-trip-review" onClick={() => setReviewOpen((open) => !open)} className="mt-0.5 inline-flex items-center gap-1 text-[14px] text-[#40464d] transition hover:text-[#0867f5]">
                  Review <ChevronDown className={clsx('size-4 transition-transform', reviewOpen && 'rotate-180')} />
                </button>
              </div>
            </div>
            {reviewOpen && <dl id="checkout-trip-review" className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-[12px] text-slate-600">
              <div><dt className="sr-only">Route</dt><dd>{b.source.name}{b.destination ? ` → ${b.destination.name}` : ' · platform entry'}</dd></div>
              <div><dt className="sr-only">Journey details</dt><dd>{fmtDay(b.journeyDate)} · {b.passengers} passenger{b.passengers === 1 ? '' : 's'} · Class {b.classCode}</dd></div>
              <div><dt className="sr-only">Train type</dt><dd>{b.type === 'UNRESERVED' ? `${b.trainType ?? 'Unreserved'} · no individual train or seat selected` : 'Platform ticket'}</dd></div>
              <div><dt className="sr-only">Booking reference</dt><dd>Booking ref · {b.bookingRef}</dd></div>
              {b.holdExpiresAt && <div><dt className="sr-only">Payment hold</dt><dd>Payment hold ends {fmtDateTime(b.holdExpiresAt)}.</dd></div>}
            </dl>}
          </section>
        </div>
      </header>

      <main className="mx-auto max-w-[592px] px-4 pb-12 pt-[30px]">
        <div role="radiogroup" aria-label="Payment method" className="overflow-hidden rounded-[29px] border border-[#cdc6ce] bg-[#fff8fc]">
          {METHODS.map(({ value, label }, index) => {
            const selected = method === value;
            return <div key={value}>
              <button type="button" role="radio" aria-checked={selected} aria-label={value === 'WALLET' ? 'R-Wallet, balance ₹23.00' : label} onClick={() => selectMethod(value)} className={clsx('flex min-h-[96px] w-full items-center gap-5 px-[17px] text-left transition-colors', selected ? 'bg-[#edf8fb]' : 'bg-transparent')}>
                {value === 'WALLET' ? <span className="flex size-[43px] shrink-0 items-center justify-center rounded-full bg-[#1250b6] text-white"><TrainFront className="size-[25px]" strokeWidth={2.4} /></span>
                  : value === 'DEMO_UPI' ? <span className="flex w-[43px] shrink-0 items-center justify-center"><ArrowUpRight className="size-7 text-[#d58b00]" strokeWidth={3} /></span>
                    : <span className="flex w-[43px] shrink-0 items-center justify-center"><CreditCard className="size-7 text-[#72777d]" strokeWidth={1.8} /></span>}
                <span className="flex-1">
                  <span className="block text-[18px] font-medium text-[#4b4f54]">{label}</span>
                  {value === 'WALLET' && <span className="mt-0.5 block text-[25px] font-extrabold leading-tight text-[#0b7959]">₹ 23.00</span>}
                </span>
                <ChevronRight className="size-6 shrink-0 text-[#1f2933]" strokeWidth={2} />
              </button>
              {index < METHODS.length - 1 && <div className="mx-px border-b border-dashed border-[#beb8c0]" />}
            </div>;
          })}
        </div>

        {method && <button type="button" onClick={continuePayment} disabled={pay.isPending} className="mt-11 flex h-[74px] w-[calc(100%-16px)] items-center justify-center rounded-full bg-[#0867f5] px-5 text-center text-[19px] font-medium text-white shadow-sm transition hover:bg-[#005ce0] disabled:opacity-60">
          {pay.isPending ? 'Processing sandbox payment…' : `Pay Using ${METHODS.find((item) => item.value === method)?.label}`}
        </button>}

        {method === 'WALLET' && walletPaise < b.totalPaise && <p className="mt-3 text-xs text-amber-800">This demo wallet may not have enough credits. <Link to="/wallet?topup=1" className="font-semibold underline">Add demo credits</Link>; the server checks the balance before payment.</p>}
        {left != null && <p className={clsx('mt-4 flex items-center justify-center gap-1.5 text-center text-xs font-semibold', left < 120 ? 'text-red-700' : 'text-[#6d5b47')} aria-live="polite"><Timer className="size-4" /> Demo payment hold expires in {mm}.</p>}
        {pay.isError && <div className="mt-4"><Alert tone="error" title="Payment not completed">{(pay.error as ApiError).message}. No real money was moved — this is a sandbox. You can retry with another method.</Alert></div>}
        <p className="mt-7 flex items-center justify-center gap-1.5 px-3 text-center text-xs text-slate-500"><ShieldCheck className="size-4 shrink-0" /> Demo checkout only — no real payment will be processed. Never enter real payment details.</p>
      </main>

      <Sheet
        open={instrumentSheet !== null}
        onClose={() => setInstrumentSheet(null)}
        title={instrumentSheet === 'upi' ? 'Sandbox UPI' : 'Sandbox card'}
        footer={<div className="space-y-2">
          <Button size="lg" block loading={pay.isPending} onClick={submitInstrument}>
            Confirm simulated payment · {payable}
          </Button>
          <Button variant="outline" block onClick={() => setInstrumentSheet(null)}>Cancel</Button>
        </div>}
      >
        <Alert tone="warning" className="mb-4">Test details only. Never enter a real UPI ID or card number. No real payment will be processed.</Alert>
        {instrumentSheet === 'upi' ? <div className="space-y-3">
          <TextField label="UPI ID (sandbox)" value={upi} onChange={(event) => setUpi(event.target.value)} error={errors.upi} placeholder="success@demoupi" autoComplete="off" />
          <p className="text-xs leading-relaxed text-slate-500">Use <button type="button" className="font-mono font-semibold text-brand-700 underline" onClick={() => setUpi('success@demoupi')}>success@demoupi</button> to approve or <button type="button" className="font-mono font-semibold text-brand-700 underline" onClick={() => setUpi('fail@demoupi')}>fail@demoupi</button> to simulate a decline.</p>
        </div> : <div className="space-y-3">
          <TextField label="Card number (test)" inputMode="numeric" autoComplete="off" value={card.number} onChange={(event) => setCard({ ...card, number: event.target.value.replace(/[^\d ]/g, '').slice(0, 19) })} error={errors.cardNumber} placeholder="4111 1111 1111 1111" />
          <div className="grid grid-cols-2 gap-3">
            <TextField label="Expiry (MM/YY)" inputMode="numeric" autoComplete="off" value={card.expiry} onChange={(event) => { let value = event.target.value.replace(/\D/g, '').slice(0, 4); if (value.length > 2) value = `${value.slice(0, 2)}/${value.slice(2)}`; setCard({ ...card, expiry: value }); }} error={errors.expiry} placeholder="12/30" />
            <TextField label="CVV" type="password" inputMode="numeric" autoComplete="off" value={card.cvv} onChange={(event) => setCard({ ...card, cvv: event.target.value.replace(/\D/g, '').slice(0, 3) })} error={errors.cvv} placeholder="123" />
          </div>
          <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
            <p className="font-semibold">Sandbox test cards</p>
            <ul className="mt-1 space-y-0.5 font-mono">
              <li><button type="button" className="underline" onClick={() => setCard({ number: '4111 1111 1111 1111', expiry: '12/30', cvv: '123' })}>4111 1111 1111 1111</button> · approved</li>
              <li><button type="button" className="underline" onClick={() => setCard({ number: '4000 0000 0000 0002', expiry: '12/30', cvv: '123' })}>4000 0000 0000 0002</button> · declined</li>
            </ul>
            <p className="mt-1">Real card numbers are rejected. Only the last 4 digits are stored.</p>
          </div>
        </div>}
      </Sheet>

      {processing && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-white/95 backdrop-blur" role="status" aria-live="assertive">
          <Loader2 className="size-12 animate-spin text-brand-700" />
          <p className="text-lg font-bold">Contacting sandbox gateway…</p>
          <p className="text-sm text-slate-500">Simulating a {method === 'WALLET' ? 'wallet debit' : method === 'DEMO_UPI' ? 'UPI collect request' : 'card authorisation'}</p>
        </div>
      )}
    </div>
  );
}
