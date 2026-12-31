import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowDownWideNarrow, ArrowLeft, RefreshCcw, Ticket, Wallet } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { fmtDate } from '@/lib/format';
import type { Booking, PageMeta } from '@/lib/types';
import { ErrorState, ListSkeleton } from '@/components/ui/feedback';

const RECENT_WINDOW_MS = 45 * 24 * 60 * 60 * 1000;
type BookingFilter = 'upcoming' | 'completed' | 'cancelled' | 'all';

const FILTERS: { value: BookingFilter; label: string }[] = [
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'all', label: 'All' },
];

function matchesFilter(booking: Booking, filter: BookingFilter, now: number) {
  const isActive = booking.status === 'CONFIRMED' && (!booking.validUntil || Date.parse(booking.validUntil) > now);
  const isCompleted = booking.status === 'CONFIRMED' && !!booking.validUntil && Date.parse(booking.validUntil) <= now;
  if (filter === 'upcoming') return isActive;
  if (filter === 'completed') return isCompleted;
  if (filter === 'cancelled') return booking.status === 'CANCELLED';
  return true;
}

function bookingRefLabel(booking: Booking) {
  const ref = booking.bookingRef.replace(/^DEMO-UTS-/, '');
  return `${booking.type === 'UNRESERVED' ? 'UTS' : 'REF'}: ${ref}`;
}

function stationLabel(name: string) {
  return name.replace(/\bJunction\b/gi, 'Jn.').toLocaleUpperCase();
}

function TicketBookingCard({ booking }: { booking: Booking }) {
  const isJourney = booking.type === 'UNRESERVED';
  const bookAgain = isJourney && booking.destination
    ? `/unreserved?from=${encodeURIComponent(booking.source.code)}&to=${encodeURIComponent(booking.destination.code)}&date=${encodeURIComponent(booking.journeyDate)}`
    : `/platform?station=${encodeURIComponent(booking.source.code)}`;

  return (
    <article className="relative mx-auto mb-5 w-full max-w-[700px] rounded-[14px] border-[1.5px] border-[#489b70] bg-[#fafafa] text-[#1c2228] shadow-[0_1px_1px_rgba(16,60,40,0.08)]">
      <div className="px-4 pb-4 pt-3">
        <div className="flex items-center justify-between gap-3">
          <span className="rounded-[10px] bg-[#f0dff5] px-3 py-1.5 text-[13px] font-bold text-[#a46bb1]">{isJourney ? 'Unreserved' : 'Platform'}</span>
          <span className="truncate text-right text-[12px] font-semibold text-[#252a30]">{bookingRefLabel(booking)}</span>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-4 text-[13px]">
          <div>
            <p className="text-[#a1a2a5]">Ticket Type</p>
            <p className="mt-0.5 font-bold tracking-[0.08em]">{isJourney ? 'JOURNEY' : 'PLATFORM'}</p>
          </div>
          <div className="text-right">
            <p className="text-[#a1a2a5]">Booking Date</p>
            <p className="mt-0.5 font-bold">{fmtDate(booking.createdAt, { weekday: 'short', day: '2-digit', month: 'short', year: '2-digit' })}</p>
          </div>
        </div>
        <div className="mt-4 flex items-center justify-between gap-2 text-[14px] font-medium tracking-wide">
          <span className="min-w-0 flex-1 truncate">{stationLabel(booking.source.name)}</span>
          {isJourney ? <span className="shrink-0 text-[11px] font-normal text-[#a2a5a8]">— {booking.distanceKm ?? '—'} km —</span> : <span className="shrink-0 text-[11px] font-normal text-[#a2a5a8]">PLATFORM ENTRY</span>}
          <span className="min-w-0 flex-1 truncate text-right">{booking.destination ? stationLabel(booking.destination.name) : booking.source.code}</span>
        </div>
      </div>

      <div className="relative mx-4 border-t border-dashed border-[#a9cbb7]">
        <span aria-hidden className="absolute -left-[27px] top-1/2 size-7 -translate-y-1/2 rounded-full border-[1.5px] border-[#489b70] bg-white" />
        <span aria-hidden className="absolute -right-[27px] top-1/2 size-7 -translate-y-1/2 rounded-full border-[1.5px] border-[#489b70] bg-white" />
      </div>

      <div className="grid h-[66px] grid-cols-[1fr_auto_1fr] items-center px-3 text-[15px] font-semibold text-[#2672bb] sm:px-5">
        <Link to={bookAgain} className="rounded-lg py-3 text-center transition hover:bg-blue-50">Book Again</Link>
        <span aria-hidden className="h-7 border-l border-[#a4a4a4]" />
        <Link to={`/tickets/${booking.id}`} className="rounded-lg py-3 text-center transition hover:bg-blue-50">View Details</Link>
      </div>
      <span className="sr-only">Demo booking only. Not valid for travel.</span>
    </article>
  );
}

export default function MyTicketsPage() {
  const nav = useNavigate();
  const [filter, setFilter] = useState<BookingFilter>('upcoming');
  const [oldestFirst, setOldestFirst] = useState(false);
  const q = useQuery({
    queryKey: ['bookings', 'my-bookings-last-45-days'],
    queryFn: () => api<{ bookings: Booking[]; meta: PageMeta }>('/bookings?scope=all&page=1&pageSize=100'),
    staleTime: 15_000,
  });

  const recentBookings = useMemo(() => {
    const now = Date.now();
    return (q.data?.bookings ?? [])
      .filter((booking) => {
        const createdAt = Date.parse(booking.createdAt);
        return Number.isFinite(createdAt) && now - createdAt <= RECENT_WINDOW_MS;
      })
      .filter((booking) => matchesFilter(booking, filter, now))
      .sort((a, b) => (Date.parse(a.createdAt) - Date.parse(b.createdAt)) * (oldestFirst ? 1 : -1));
  }, [q.data, filter, oldestFirst]);

  const pageBack = () => nav('/');
  const selectedLabel = FILTERS.find((item) => item.value === filter)?.label ?? 'All';

  return (
    <div className="relative -mx-4 min-h-dvh bg-white pb-28 md:mx-0 md:min-h-0 md:pb-0">
      <header className="-mx-0 bg-[#0867f5] px-4 pb-4 pt-[max(10px,env(safe-area-inset-top))] text-white md:rounded-2xl md:px-5 md:pt-4">
        <div className="mx-auto flex min-h-[104px] max-w-[700px] items-center gap-4">
          <button type="button" onClick={pageBack} aria-label="Go back" className="flex size-[52px] shrink-0 items-center justify-center rounded-full border border-white/80 text-white transition hover:bg-white/10">
            <ArrowLeft className="size-6" />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="text-[22px] font-semibold tracking-tight">My Bookings</h1>
            <p className="mt-1 max-w-[300px] text-[14px] leading-[1.25] text-white/90">Tickets from last 45 days are displayed</p>
          </div>
          <button type="button" onClick={() => setOldestFirst((value) => !value)} aria-label={oldestFirst ? 'Sort newest first' : 'Sort oldest first'} className="flex size-11 shrink-0 items-center justify-center rounded-full text-white transition hover:bg-white/10">
            <ArrowDownWideNarrow className="size-7" />
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-[700px] px-4 pb-4 pt-2 md:px-0 md:pt-4">
        {q.isPending || q.isError || recentBookings.length > 0 ? <div className="mb-4 flex min-h-10 items-center justify-between gap-3 px-1">
          <span className="w-9" aria-hidden />
          <h2 className="flex-1 text-center text-[16px] font-bold text-[#409b70]" aria-live="polite">{selectedLabel}{!q.isPending && !q.isError ? ` (${recentBookings.length})` : ''}</h2>
          <button type="button" onClick={() => void q.refetch()} aria-label="Refresh bookings" className="flex size-9 items-center justify-center rounded-full text-[#8b8e91] transition hover:bg-slate-100">
            <RefreshCcw className={`size-5 ${q.isFetching ? 'animate-spin' : ''}`} />
          </button>
        </div> : null}

        {q.isPending ? <ListSkeleton rows={3} /> : q.isError ? <ErrorState message={(q.error as Error).message} onRetry={() => void q.refetch()} /> : recentBookings.length ? (
          <div>{recentBookings.map((booking) => <TicketBookingCard key={booking.id} booking={booking} />)}</div>
        ) : (
          <div className="flex min-h-[58dvh] flex-col items-center justify-center px-5 pb-10 text-center text-[#b4b6b9]">
            <Ticket className="mb-5 size-[74px] stroke-[3] text-[#d2d2d2]" aria-hidden />
            <p className="text-[16px] tracking-wide">No Tickets Found. Swipe down to refresh.</p>
            <button type="button" onClick={() => void q.refetch()} className="mt-4 inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-50"><RefreshCcw className="size-4" /> Refresh</button>
          </div>
        )}
      </main>

      <div className="hidden md:mx-auto md:block md:max-w-[700px] md:px-0 md:pb-3">
        <BookingFilterBar filter={filter} setFilter={setFilter} />
      </div>
      <div className="fixed inset-x-0 bottom-0 z-30 md:hidden">
        <BookingFilterBar filter={filter} setFilter={setFilter} />
      </div>
    </div>
  );
}

function BookingFilterBar({ filter, setFilter }: { filter: BookingFilter; setFilter: (value: BookingFilter) => void }) {
  return (
    <nav aria-label="Booking status" className="rounded-t-[20px] border border-[#cbd4d8] bg-[#e2f6fc] px-2 pb-[max(8px,env(safe-area-inset-bottom))] pt-3 shadow-[0_-2px_5px_rgba(0,0,0,0.12)] md:rounded-2xl">
      <div role="tablist" aria-label="Filter bookings" className="mx-auto flex max-w-[700px] gap-1.5">
        {FILTERS.map(({ value, label }) => {
          const selected = filter === value;
          return <button key={value} type="button" role="tab" aria-selected={selected} onClick={() => setFilter(value)} className={`flex min-h-[66px] flex-1 flex-col items-center justify-center gap-1 rounded-[14px] px-1 text-[11px] transition ${selected ? 'bg-white text-[#b78a43] shadow-sm' : 'text-[#72787c] hover:bg-white/55'}`}>
            <Wallet className="size-6" strokeWidth={selected ? 2.5 : 2} fill={selected ? '#f1c46a' : 'none'} />
            <span>{label}</span>
          </button>;
        })}
      </div>
    </nav>
  );
}
