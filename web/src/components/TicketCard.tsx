import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { fmtDateTime, inr, TRAIN_TYPE_LABEL } from '@/lib/format';
import type { Booking } from '@/lib/types';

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

function Detail({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[9px] font-bold uppercase tracking-[0.08em] text-slate-500">{label}</dt>
      <dd className="mt-0.5 min-w-0 text-[12px] font-semibold leading-snug text-slate-900">{value}</dd>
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
      <div className="flex w-9 shrink-0 items-center justify-center border-r border-dashed border-white/60 px-1">
        <span className="rotate-180 whitespace-nowrap text-[12px] font-extrabold tracking-[0.12em] text-white [writing-mode:vertical-rl]">INDIAN RAILWAYS</span>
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
      <div className="flex w-9 shrink-0 items-center justify-center border-l border-dashed border-white/60 px-1">
        <span className="whitespace-nowrap text-[12px] font-extrabold tracking-[0.12em] text-white [writing-mode:vertical-rl]">भारतीय रेल</span>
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
export function TicketCard({ b }: { b: Booking }) {
  const isPlatform = b.type === 'PLATFORM';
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

        <section className="relative z-10 overflow-hidden rounded-xl bg-white ring-1 ring-slate-200/80">
          <header className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-2.5 sm:px-5">
            <div className="min-w-0">
              <p className="truncate text-[10px] font-extrabold uppercase tracking-[0.1em] text-slate-600">{typeName}</p>
              <p className="mt-0.5 truncate font-mono text-[15px] font-extrabold tracking-[0.16em] text-[#172b59]">{previewRef}</p>
              <p className="mt-0.5 text-[8px] font-bold uppercase tracking-[0.12em] text-slate-500">Display-only demo number</p>
              <p className="mt-1 break-all text-[8px] font-medium leading-snug text-slate-500">Booking reference · {b.bookingRef}</p>
            </div>
            <span aria-label={`Booking status: ${b.status}`} className={clsx(
              'inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-wider',
              b.status === 'CONFIRMED' ? 'bg-emerald-100 text-emerald-700' : b.status === 'PENDING_PAYMENT' ? 'bg-amber-100 text-amber-800' : 'bg-slate-200 text-slate-700',
            )}>
              {b.status === 'CONFIRMED' && <span aria-hidden="true" className="size-1.5 rounded-full bg-emerald-800" />}
              {statusLabel(b.status)}
            </span>
          </header>

          <div className="px-4 py-3 sm:px-5">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
              <Detail label={isPlatform ? 'Station' : 'Source'} value={<StationValue station={b.source} />} />
              <Detail label="Destination" value={!isPlatform && b.destination ? <StationValue station={b.destination} /> : <span className="text-slate-400">—</span>} />
              <Detail label="Distance (est.)" value={b.distanceKm != null ? `~${b.distanceKm} km` : '—'} />
              <Detail label="Passengers" value={passengerSummary(b)} />
              <Detail label="Ticket type" value={isPlatform ? 'PLATFORM' : 'JOURNEY'} />
              <Detail label="Train type" value={TRAIN_TYPE_LABEL[b.trainType ?? '']?.toUpperCase() ?? '—'} />
              <Detail label="Class" value={className} />
              <Detail label="Fare" value={inr(b.totalPaise, { decimals: true })} />
            </dl>

            <p aria-label="Ticket validity" className="mt-3 text-center text-[9px] font-medium leading-snug text-slate-600">{validityText(b)}</p>
            <p className="mt-2 text-center text-[9px] font-extrabold leading-snug tracking-wide text-red-700">DEMO TICKET - NOT VALID FOR ACTUAL RAILWAY TRAVEL</p>
          </div>
        </section>
      </div>
      <div aria-hidden="true" className="h-2 bg-sky-400" />
    </article>
  );
}
