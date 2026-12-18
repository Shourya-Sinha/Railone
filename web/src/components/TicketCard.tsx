import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { fmtDateTime, fmtDay, inr, METHOD_LABEL, TRAIN_TYPE_LABEL } from '@/lib/format';
import type { Booking, BookingPayment } from '@/lib/types';
import { QRCode } from './QRCode';

function bookingStamp(value: string | Date) {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(value));
}

const PREVIEW_CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const PREVIEW_DOT_PATTERN: React.CSSProperties = {
  backgroundImage: 'radial-gradient(circle, rgba(255,255,255,.18) .65px, transparent 1px)',
  backgroundSize: '9px 9px',
};

/** Stable display-only codes derived from the persisted booking id, never payment references. */
function demoPreviewNumbers(bookingId: string) {
  let seed = 0x811c9dc5;
  for (const char of bookingId) seed = Math.imul(seed ^ char.charCodeAt(0), 0x01000193) >>> 0;
  const next = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed; };
  const ticketNumber = `R${String(10_000 + (next() % 90_000))}`;
  const previewRef = `X${Array.from({ length: 9 }, () => PREVIEW_CODE_ALPHABET[next() % PREVIEW_CODE_ALPHABET.length]).join('')}`;
  return { ticketNumber, previewRef };
}

function Detail({ label, value, mono, wide }: { label: string; value: React.ReactNode; mono?: boolean; wide?: boolean }) {
  return (
    <div className={wide ? 'col-span-2 min-w-0' : 'min-w-0'}>
      <dt className="text-[9px] font-bold uppercase tracking-[0.08em] text-slate-500">{label}</dt>
      <dd className={clsx('mt-0.5 min-w-0 text-[12px] font-semibold leading-snug text-slate-900', mono && 'break-all font-mono tracking-wide')}>
        {value}
      </dd>
    </div>
  );
}

function StationValue({ station }: { station: NonNullable<Booking['destination']> | Booking['source'] }) {
  return (
    <span className="block min-w-0">
      <span className="block truncate font-extrabold uppercase">{station.name}</span>
      <span className="mt-0.5 block text-[10px] font-medium text-slate-500">{station.code}</span>
    </span>
  );
}

function DemoPreviewTimer({ createdAt, ticketNumber }: { createdAt: string; ticketNumber: string }) {
  const [secondsLeft, setSecondsLeft] = useState(5 * 60);

  useEffect(() => {
    const deadline = Date.now() + 5 * 60 * 1000;
    const interval = window.setInterval(() => {
      setSecondsLeft(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  const clock = `${String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:${String(secondsLeft % 60).padStart(2, '0')}`;
  return (
    <div style={PREVIEW_DOT_PATTERN} aria-label="Demo ticket preview and countdown" className="relative z-10 flex min-h-[230px] items-stretch overflow-hidden bg-black text-white">
      <div className="flex w-8 shrink-0 items-center justify-center border-r border-dashed border-white/60 px-1">
        <span className="rotate-180 whitespace-nowrap text-[8px] font-extrabold tracking-[0.15em] text-white [writing-mode:vertical-rl]">भारतीय रेल</span>
      </div>
      <div className="flex min-w-0 flex-1 flex-col items-center justify-center bg-black/10 px-2 py-4 text-center sm:px-3">
        <p className="mb-1 text-[8px] font-bold uppercase tracking-[0.14em] text-white/75">RAILWAYONE PRO · SIMULATED DEMO · NOT OFFICIAL</p>
        <p className="text-[12px] font-bold tracking-wide text-white">{secondsLeft ? 'Dynamic preview will close in' : 'Preview expired · booking unchanged'}</p>
        <span className={clsx('mt-1 font-mono text-[38px] font-black leading-none tabular-nums tracking-tight', secondsLeft ? 'text-red-500' : 'text-slate-300')} aria-live="polite" aria-label={`Preview ${secondsLeft ? 'time remaining' : 'expired'} ${clock}`}>
          {clock}
        </span>
        <p className="mt-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-300">Ticket Booking Date &amp; Time</p>
        <p className="mt-0.5 text-[17px] font-extrabold tabular-nums text-amber-300">{bookingStamp(createdAt)}</p>
        <p className="mt-2 text-[9px] font-bold uppercase tracking-[0.14em] text-white/65">Demo ticket no.</p>
        <p className="font-mono text-[15px] font-extrabold tracking-[0.2em] text-white">{ticketNumber}</p>
        <p className="mt-1 text-[10px] font-extrabold uppercase tracking-[0.12em] text-white">Ticket is Non-Transferable</p>
        {secondsLeft === 0 && <p role="status" className="mt-2 text-[9px] font-bold text-amber-300">Preview expired — display only; your booking is unchanged.</p>}
      </div>
      <div className="flex w-8 shrink-0 items-center justify-center border-l border-dashed border-white/60 px-1">
        <span className="whitespace-nowrap text-[8px] font-extrabold tracking-[0.15em] text-white [writing-mode:vertical-rl]">INDIAN RAILWAY</span>
      </div>
    </div>
  );
}

function statusLabel(status: Booking['status']) {
  if (status === 'CONFIRMED') return 'ACTIVE';
  if (status === 'PENDING_PAYMENT') return 'PAYMENT PENDING';
  return status;
}

function passengerSummary(b: Booking) {
  if (b.type === 'PLATFORM') return `${b.adults} ${b.adults === 1 ? 'Person' : 'People'}`;
  const adults = `${b.adults} Adult${b.adults === 1 ? '' : 's'}`;
  const children = b.children === 0 ? '0 Child' : `${b.children} Child${b.children === 1 ? '' : 'ren'}`;
  return `${adults}, ${children}`;
}

function validityText(b: Booking) {
  if (b.status === 'CONFIRMED' && b.validFrom && b.validUntil) return `Valid from ${fmtDateTime(b.validFrom)} until ${fmtDateTime(b.validUntil)}`;
  if (b.status === 'CONFIRMED' && b.validUntil) return `Valid until ${fmtDateTime(b.validUntil)}`;
  if (b.status === 'CONFIRMED' && b.validFrom) return `Valid from ${fmtDateTime(b.validFrom)}`;
  if (b.status === 'PENDING_PAYMENT' && b.holdExpiresAt) return `Payment hold ends ${fmtDateTime(b.holdExpiresAt)}`;
  if (b.status === 'CANCELLED' && b.cancelledAt) return `Cancelled ${fmtDateTime(b.cancelledAt)}`;
  if (b.status === 'EXPIRED' && b.holdExpiresAt) return `Payment hold expired ${fmtDateTime(b.holdExpiresAt)}`;
  if (b.status === 'EXPIRED') return 'Payment window expired';
  return 'Validity timestamps unavailable';
}

/** Ticket-style details for a simulated booking, with its five-minute preview timer. */
export function TicketCard({ b, payment, passengerPhone }: { b: Booking; payment?: BookingPayment | null; passengerPhone?: string | null }) {
  const isPlatform = b.type === 'PLATFORM';
  const voided = b.status !== 'CONFIRMED';
  const typeName = isPlatform ? 'Platform Ticket' : 'Journey Ticket';
  const className = isPlatform ? 'PLATFORM' : b.classCode === 'II' ? 'SECOND' : b.classCode;
  const { ticketNumber, previewRef } = demoPreviewNumbers(b.id);

  return (
    <article aria-label={`Demo ticket ${b.bookingRef}`} className="print-area relative mx-auto max-w-md overflow-hidden rounded-[20px] bg-white shadow-raised ring-1 ring-slate-200">
      <div aria-hidden="true" className="h-2 bg-sky-400" />
      <DemoPreviewTimer createdAt={b.createdAt} ticketNumber={ticketNumber} />

      <div className="relative z-10 bg-[#f2f5fa] px-3 py-3 sm:px-4">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 flex flex-col items-center justify-center gap-24 overflow-hidden">
          {[0, 1].map((i) => <span key={i} className="-rotate-[25deg] whitespace-nowrap text-4xl font-black tracking-[0.16em] text-red-600/[0.035]">DEMO ONLY · DEMO ONLY</span>)}
        </div>

        <header className="relative z-10 mb-2 grid grid-cols-[64px_minmax(0,1fr)_auto] items-center gap-2 rounded-xl bg-white px-2.5 py-2.5 ring-1 ring-slate-200/80 sm:gap-3 sm:px-3">
          <div className="shrink-0 rounded-lg bg-white p-0.5 ring-1 ring-slate-200">
            <QRCode value={b.qrPayload ?? `RAILWAYONE-PRO-DEMO|DEMO ONLY — NOT VALID FOR TRAVEL|REF:${b.bookingRef}|VOID`} size={60} label="Demo ticket QR code" void={voided} />
          </div>
          <div className="min-w-0">
            <p className="truncate text-[10px] font-extrabold uppercase tracking-[0.1em] text-slate-600">{typeName}</p>
            <p className="mt-0.5 truncate font-mono text-[15px] font-extrabold tracking-[0.16em] text-[#172b59]">{previewRef}</p>
            <p className="mt-0.5 text-[8px] font-bold uppercase tracking-[0.12em] text-slate-500">Demo preview ref</p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1">
            <span aria-label={`Booking status: ${b.status}`} className={clsx(
              'rounded-full px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-wider',
              b.status === 'CONFIRMED' ? 'bg-emerald-100 text-emerald-700' : b.status === 'PENDING_PAYMENT' ? 'bg-amber-100 text-amber-800' : 'bg-slate-200 text-slate-700',
            )}>
              {statusLabel(b.status)}
            </span>
            <span className="text-[8px] font-semibold uppercase tracking-wide text-slate-500">{b.status}</span>
          </div>
        </header>

        <dl className="relative z-10 grid grid-cols-2 gap-x-3 gap-y-2.5 rounded-xl bg-white p-3 ring-1 ring-slate-200/80 sm:gap-x-4 sm:gap-y-3">
          <Detail label="Booking status" value={b.status} />
          <Detail label={isPlatform ? 'Station' : 'Source'} value={<StationValue station={b.source} />} />
          {!isPlatform && <Detail label="Destination" value={b.destination ? <StationValue station={b.destination} /> : <span className="text-slate-400">—</span>} />}
          {!isPlatform && <Detail label="Distance (est.)" value={b.distanceKm != null ? `~${b.distanceKm} km` : '—'} />}
          <Detail label={isPlatform ? 'Visitor' : 'Passengers'} value={passengerSummary(b)} />
          <Detail label="Registered passenger mobile" value={passengerPhone || 'Not provided'} wide />
          <Detail label="Ticket type" value={isPlatform ? 'PLATFORM' : 'JOURNEY'} />
          {!isPlatform && <Detail label="Train type" value={TRAIN_TYPE_LABEL[b.trainType ?? '']?.toUpperCase() ?? '—'} />}
          <Detail label="Journey date" value={fmtDay(b.journeyDate)} />
          <Detail label="Class" value={className} />
          {b.trainNumber && <Detail label="Train" value={`${b.trainNumber}${b.trainName ? ` · ${b.trainName}` : ''}`} />}
          <Detail label="Fare" value={inr(b.totalPaise, { decimals: true })} />
          <Detail label="Payment method" value={b.paymentMethod ? METHOD_LABEL[b.paymentMethod] : 'Unpaid'} />
          {payment?.txnRef && <Detail label="Payment reference" value={payment.txnRef} mono wide />}
          {payment?.method === 'DEMO_UPI' && payment.vpa && <Detail label="UPI ID (masked)" value={payment.vpa} />}
          {payment?.method === 'DEMO_CARD' && payment.last4 && <Detail label="Demo card" value={`•••• ${payment.last4}`} />}
        </dl>

        <div className="relative z-10 mt-2.5 rounded-xl border border-dashed border-brand-200 bg-white/80 px-3 py-2">
          <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-slate-500">Persisted booking reference</p>
          <p className="mt-0.5 break-all font-mono text-[10px] font-semibold tracking-wide text-slate-700">{b.bookingRef}</p>
        </div>

        <div className="relative z-10 mt-2.5 rounded-xl bg-white px-3 py-2.5 ring-1 ring-slate-200/80">
          <p className="text-[9px] font-bold uppercase tracking-[0.1em] text-slate-500">Validity</p>
          <p className="mt-0.5 text-[10px] font-semibold leading-snug text-slate-700">{validityText(b)}</p>
          {b.status === 'CONFIRMED' && b.validityRule && <p className="mt-1 text-[9px] leading-snug text-slate-500">{b.validityRule}</p>}
          {b.paidAt && <p className="mt-1 text-[9px] text-slate-500">Payment recorded {fmtDateTime(b.paidAt)}</p>}
          <p className="mt-1 text-[9px] text-slate-500">Sample data · simulated booking record</p>
        </div>
        <p className="relative z-10 mt-2 rounded-lg bg-red-50 px-2 py-1.5 text-center text-[9px] font-extrabold leading-snug tracking-wide text-red-700 ring-1 ring-red-100">DEMO TICKET - NOT VALID FOR ACTUAL RAILWAY TRAVEL</p>
      </div>
      <div aria-hidden="true" className="h-2 bg-sky-400" />
    </article>
  );
}
