import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { fmtDateTime, fmtDay, inr, METHOD_LABEL, TRAIN_TYPE_LABEL } from '@/lib/format';
import type { Booking } from '@/lib/types';
import { LogoMark } from './Logo';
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

function DemoPreviewTimer({ createdAt }: { createdAt: string }) {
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
    <div className="relative z-10 flex min-h-[148px] items-stretch overflow-hidden bg-[#101419] text-white">
      <div className="flex w-7 shrink-0 items-center justify-center border-r border-white/10 bg-black/20 px-1">
        <span className="rotate-180 text-[8px] font-extrabold tracking-[0.16em] text-slate-300 [writing-mode:vertical-rl]">RAILWAYONE PRO</span>
      </div>
      <div className="flex min-w-0 flex-1 flex-col items-center justify-center px-3 py-3 text-center">
        <p className="text-[10px] font-bold tracking-wide text-slate-200">Dynamic preview · countdown</p>
        <span className={clsx('mt-0.5 font-mono text-[34px] font-black leading-none tabular-nums tracking-tight', secondsLeft ? 'text-red-500' : 'text-slate-300')} aria-live="polite">
          {clock}
        </span>
        <p className="mt-2 text-[9px] font-semibold uppercase tracking-[0.12em] text-slate-300">Ticket booking date &amp; time</p>
        <p className="mt-0.5 text-[15px] font-extrabold tabular-nums text-amber-400">{bookingStamp(createdAt)}</p>
        <p className="mt-1 text-[9px] text-slate-400">Demo preview · non-transferable</p>
        {secondsLeft === 0 && <p className="mt-1 text-[9px] text-slate-400">Timer ended · booking remains in My Bookings</p>}
      </div>
      <div className="flex w-7 shrink-0 items-center justify-center border-l border-white/10 bg-black/20 px-1">
        <span className="text-[8px] font-extrabold tracking-[0.16em] text-slate-300 [writing-mode:vertical-rl]">DEMO PREVIEW</span>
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
  if (b.status === 'CONFIRMED' && b.validUntil) return `Valid until ${fmtDateTime(b.validUntil)}`;
  if (b.status === 'PENDING_PAYMENT' && b.holdExpiresAt) return `Payment hold ends ${fmtDateTime(b.holdExpiresAt)}`;
  if (b.status === 'CANCELLED' && b.cancelledAt) return `Cancelled ${fmtDateTime(b.cancelledAt)}`;
  if (b.status === 'EXPIRED') return 'Payment window expired';
  return 'Validity details unavailable';
}

/** Ticket-style details for a simulated booking, with its five-minute preview timer. */
export function TicketCard({ b }: { b: Booking }) {
  const isPlatform = b.type === 'PLATFORM';
  const voided = b.status !== 'CONFIRMED';
  const typeName = isPlatform ? 'Platform Ticket' : 'Journey Ticket';
  const className = isPlatform ? 'PLATFORM' : b.classCode === 'II' ? 'SECOND' : b.classCode;

  return (
    <article aria-label={`Demo ticket ${b.bookingRef}`} className="print-area relative mx-auto max-w-md overflow-hidden rounded-[20px] bg-white shadow-raised ring-1 ring-slate-200">
      <div aria-hidden="true" className="h-2 bg-sky-400" />
      <DemoPreviewTimer createdAt={b.createdAt} />

      <div className="relative z-10 bg-[#f2f5fa] px-3 py-3 sm:px-4">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 flex flex-col items-center justify-center gap-24 overflow-hidden">
          {[0, 1].map((i) => <span key={i} className="-rotate-[25deg] whitespace-nowrap text-4xl font-black tracking-[0.16em] text-red-600/[0.035]">DEMO ONLY · DEMO ONLY</span>)}
        </div>

        <header className="relative z-10 mb-2 flex items-start justify-between gap-2 rounded-xl bg-white px-3 py-2.5 ring-1 ring-slate-200/80">
          <div className="flex min-w-0 items-center gap-2">
            <LogoMark className="size-8 shrink-0 rounded-lg ring-1 ring-brand-100" />
            <div className="min-w-0">
              <p className="truncate text-[9px] font-bold uppercase tracking-[0.1em] text-slate-500">{typeName}</p>
              <p className="truncate font-mono text-[12px] font-extrabold tracking-wide text-[#172b59]">{b.bookingRef}</p>
            </div>
          </div>
          <span className={clsx(
            'shrink-0 rounded-full px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-wider',
            b.status === 'CONFIRMED' ? 'bg-emerald-100 text-emerald-700' : b.status === 'PENDING_PAYMENT' ? 'bg-amber-100 text-amber-800' : 'bg-slate-200 text-slate-700',
          )}>
            {statusLabel(b.status)}
          </span>
        </header>

        <dl className="relative z-10 grid grid-cols-2 gap-x-3 gap-y-2.5 rounded-xl bg-white p-3 ring-1 ring-slate-200/80 sm:gap-x-4 sm:gap-y-3">
          <Detail label={isPlatform ? 'Station' : 'Source'} value={<StationValue station={b.source} />} />
          {!isPlatform && <Detail label="Destination" value={b.destination ? <StationValue station={b.destination} /> : <span className="text-slate-400">—</span>} />}
          {!isPlatform && <Detail label="Distance (est.)" value={b.distanceKm != null ? `~${b.distanceKm} km` : '—'} />}
          <Detail label={isPlatform ? 'Visitor' : 'Passenger'} value={passengerSummary(b)} />
          <Detail label="Ticket type" value={isPlatform ? 'PLATFORM' : 'JOURNEY'} />
          {!isPlatform && <Detail label="Train types" value={TRAIN_TYPE_LABEL[b.trainType ?? '']?.toUpperCase() ?? '—'} />}
          <Detail label="Journey date" value={fmtDay(b.journeyDate)} />
          <Detail label="Class" value={className} />
          {b.trainNumber && <Detail label="Train" value={`${b.trainNumber}${b.trainName ? ` · ${b.trainName}` : ''}`} />}
          <Detail label="Fare" value={inr(b.totalPaise, { decimals: true })} />
          <Detail label="Payment" value={b.paymentMethod ? METHOD_LABEL[b.paymentMethod] : 'Unpaid'} />
        </dl>

        <div className="relative z-10 mt-2.5 rounded-xl border border-dashed border-brand-200 bg-white/80 px-3 py-2">
          <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-slate-500">Booking UIN</p>
          <p className="mt-0.5 break-all font-mono text-[10px] font-semibold tracking-wide text-slate-700">{b.bookingRef}</p>
        </div>

        <div className="relative z-10 mt-2.5 flex items-center justify-between gap-3 rounded-xl bg-white px-3 py-2.5 ring-1 ring-slate-200/80">
          <div className="min-w-0 flex-1">
            <p className="text-[9px] font-bold uppercase tracking-[0.1em] text-slate-500">Validity</p>
            <p className="mt-0.5 text-[10px] font-semibold leading-snug text-slate-700">{validityText(b)}</p>
            {b.validFrom && b.status === 'CONFIRMED' && <p className="mt-0.5 text-[9px] text-slate-500">Valid from {fmtDateTime(b.validFrom)}</p>}
            <p className="mt-1 text-[9px] text-slate-500">Sample data · simulated booking record</p>
          </div>
          <div className="shrink-0 rounded-lg bg-white p-1 ring-1 ring-slate-200">
            <QRCode value={b.qrPayload ?? `RAILWAYONE-PRO-DEMO|DEMO ONLY — NOT VALID FOR TRAVEL|REF:${b.bookingRef}|VOID`} size={74} void={voided} />
          </div>
        </div>
      </div>
      <div aria-hidden="true" className="h-2 bg-sky-400" />
    </article>
  );
}
