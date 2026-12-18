import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { DoorOpen, TrainFront } from 'lucide-react';
import { fmtDateTime, fmtDay, inr, METHOD_LABEL, TRAIN_TYPE_LABEL } from '@/lib/format';
import type { Booking } from '@/lib/types';
import { LogoMark } from './Logo';
import { DemoOnlyBanner } from './DemoBanner';
import { QRCode } from './QRCode';

function Detail({ label, value, mono, wide }: { label: string; value: React.ReactNode; mono?: boolean; wide?: boolean }) {
  return (
    <div className={wide ? 'col-span-2' : undefined}>
      <dt className="text-[10px] font-bold uppercase tracking-[0.08em] text-slate-500">{label}</dt>
      <dd className={clsx('mt-0.5 text-[13px] font-semibold leading-snug text-slate-900', mono && 'font-mono tracking-wide')}>{value}</dd>
    </div>
  );
}

function DemoPreviewTimer() {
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
    <div className="relative z-10 bg-[#101419] px-4 py-3 text-white">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-300">Dynamic demo preview</p>
          <p className="mt-0.5 text-[10px] text-slate-400">Preview timer · does not change booking status</p>
        </div>
        <span className={clsx('font-mono text-[27px] font-black tabular-nums leading-none', secondsLeft ? 'text-red-500' : 'text-slate-300')} aria-live="polite">{clock}</span>
      </div>
      {secondsLeft === 0 && <p className="mt-2 border-t border-white/10 pt-2 text-[10px] text-slate-300">Preview timer ended. This demo booking remains available in My Bookings.</p>}
    </div>
  );
}

/** Ticket-style details for a demo booking. Watermark and warning are always visible. */
export function TicketCard({ b }: { b: Booking }) {
  const isPlatform = b.type === 'PLATFORM';
  const voided = b.status !== 'CONFIRMED';
  const passengers = isPlatform
    ? `${b.adults} visitor${b.adults !== 1 ? 's' : ''}`
    : [b.adults && `${b.adults} Adult${b.adults > 1 ? 's' : ''}`, b.children && `${b.children} Child${b.children > 1 ? 'ren' : ''}`].filter(Boolean).join(', ');
  const status = b.status === 'CONFIRMED' ? 'DEMO ACTIVE' : b.status === 'PENDING_PAYMENT' ? 'PAYMENT PENDING' : b.status;

  return (
    <article aria-label={`Demo ticket ${b.bookingRef}`} className="print-area relative mx-auto max-w-md overflow-hidden rounded-[24px] bg-white shadow-raised ring-1 ring-slate-200">
      <div aria-hidden className="pointer-events-none absolute inset-0 z-0 flex flex-col items-center justify-center gap-24 overflow-hidden">
        {[0, 1, 2].map((i) => <span key={i} className="-rotate-[25deg] whitespace-nowrap text-5xl font-black tracking-[0.16em] text-red-600/[0.045]">DEMO ONLY · DEMO ONLY</span>)}
      </div>

      <header className="relative z-10 flex items-center justify-between gap-3 bg-gradient-to-r from-brand-800 to-brand-600 px-4 py-3.5 text-white">
        <div className="flex min-w-0 items-center gap-2.5">
          <LogoMark className="size-9 rounded-xl ring-1 ring-white/30" />
          <div className="min-w-0 leading-tight">
            <p className="truncate text-[14px] font-extrabold tracking-tight">RailwayOne Pro</p>
            <p className="truncate text-[10px] text-brand-100">Simulated booking details</p>
          </div>
        </div>
        <span className="shrink-0 rounded-md bg-white/15 px-2 py-1 text-[9px] font-extrabold uppercase tracking-wider">{isPlatform ? 'Platform' : 'Journey'}</span>
      </header>
      <DemoOnlyBanner compact className="relative z-10" />
      <DemoPreviewTimer />

      <div className="relative z-10 bg-[#f4f7fb] px-4 py-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div>
            <p className="text-[10px] font-semibold text-slate-500">{isPlatform ? 'Platform pass · demo' : 'Unreserved journey · demo'}</p>
            <p className="mt-0.5 text-xs font-bold text-slate-800">Booking reference <span className="font-mono text-brand-700">{b.bookingRef}</span></p>
          </div>
          <span className={clsx('shrink-0 rounded-full px-2.5 py-1 text-[9px] font-extrabold tracking-wide', b.status === 'CONFIRMED' ? 'bg-emerald-100 text-emerald-700' : b.status === 'PENDING_PAYMENT' ? 'bg-amber-100 text-amber-700' : 'bg-red-100 text-red-700')}>
            {status}
          </span>
        </div>

        {isPlatform ? (
          <div className="flex items-center gap-3 rounded-xl bg-white p-3 ring-1 ring-slate-200/80">
            <span className="flex size-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600"><DoorOpen className="size-5" /></span>
            <div><p className="text-[9px] font-bold uppercase tracking-wider text-slate-500">Station</p><p className="text-base font-extrabold text-slate-900">{b.source.code}</p><p className="text-[11px] text-slate-600">{b.source.name}</p></div>
          </div>
        ) : (
          <div className="flex items-center gap-2 rounded-xl bg-white p-3 ring-1 ring-slate-200/80">
            <div className="min-w-0 flex-1">
              <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500">Source</p>
              <p className="text-[22px] font-black leading-tight text-[#172b59]">{b.source.code}</p>
              <p className="truncate text-[10px] text-slate-600">{b.source.name}</p>
            </div>
            <div className="flex min-w-[74px] flex-col items-center text-brand-600">
              <TrainFront className="size-4" aria-hidden="true" />
              <span className="mt-1 w-full border-t border-dashed border-brand-300" />
              <span className="mt-1 text-[9px] font-medium text-slate-500">{b.distanceKm ? `~${b.distanceKm} km` : 'Demo route'}</span>
            </div>
            <div className="min-w-0 flex-1 text-right">
              <p className="text-[9px] font-bold uppercase tracking-wider text-slate-500">Destination</p>
              <p className="text-[22px] font-black leading-tight text-[#172b59]">{b.destination?.code ?? '—'}</p>
              <p className="truncate text-[10px] text-slate-600">{b.destination?.name ?? ''}</p>
            </div>
          </div>
        )}

        <dl className="relative mt-3 grid grid-cols-2 gap-x-3 gap-y-3 rounded-xl bg-white p-3 ring-1 ring-slate-200/80">
          <Detail label="Journey date" value={fmtDay(b.journeyDate)} />
          <Detail label="Passengers" value={passengers} />
          {!isPlatform && <Detail label="Ticket type" value="Journey" />}
          {!isPlatform && <Detail label="Train type" value={TRAIN_TYPE_LABEL[b.trainType ?? ''] ?? '—'} />}
          {!isPlatform && <Detail label="Class" value={b.classCode === 'II' ? 'Second class' : b.classCode} />}
          <Detail label="Demo fare" value={inr(b.totalPaise)} />
          <Detail label="Payment" value={b.paymentMethod ? METHOD_LABEL[b.paymentMethod] : 'Unpaid'} />
          <Detail label="Booked at" value={fmtDateTime(b.createdAt)} />
          {b.validUntil && b.status === 'CONFIRMED' && <Detail label="Demo record valid until" value={fmtDateTime(b.validUntil)} wide />}
          {b.status === 'CANCELLED' && b.refundPaise != null && <Detail label="Demo refund to wallet" value={inr(b.refundPaise)} wide />}
          <Detail label="Demo UIN" value={b.bookingRef} mono wide />
        </dl>
      </div>

      <div className="relative z-10 mx-4 flex items-center py-1" aria-hidden="true">
        <span className="-ml-7 size-5 rounded-full bg-white ring-1 ring-slate-200" />
        <span className="mx-2 flex-1 border-t-2 border-dashed border-slate-200" />
        <span className="-mr-7 size-5 rounded-full bg-white ring-1 ring-slate-200" />
      </div>

      <div className="relative z-10 flex flex-col items-center px-4 pb-4 pt-1">
        <div className="relative rounded-xl bg-white p-1.5 ring-1 ring-slate-200">
          <QRCode value={b.qrPayload ?? `RAILWAYONE-PRO-DEMO|DEMO ONLY — NOT VALID FOR TRAVEL|REF:${b.bookingRef}|VOID`} void={voided} />
          {voided && <span className="absolute inset-0 flex items-center justify-center"><span className="-rotate-12 rounded-lg border-2 border-red-600 bg-white/90 px-2 py-1 text-sm font-black uppercase tracking-wider text-red-600">{b.status === 'CANCELLED' ? 'Cancelled' : b.status === 'EXPIRED' ? 'Expired' : 'Unpaid'}</span></span>}
        </div>
        <p className="mt-2 text-center text-[10px] font-extrabold uppercase tracking-wider text-red-600">Simulated QR · not a travel credential</p>
        <p className="mt-1 max-w-sm text-center text-[10px] leading-snug text-slate-500">This independent prototype uses sample data and sandbox payments. It is not issued by railway authorities and cannot be used to travel.</p>
      </div>
      <DemoOnlyBanner compact className="relative z-10" />
    </article>
  );
}
