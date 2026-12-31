import { describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import type { Booking } from '@/lib/types';
import { TicketCard } from '../TicketCard';

const booking: Booking = {
  id: 'booking-1',
  bookingRef: 'DEMO-UTS-ABC12345',
  type: 'UNRESERVED',
  status: 'CONFIRMED',
  source: { code: 'DWA', name: 'Dewas Junction', city: 'Dewas' },
  destination: { code: 'BPL', name: 'Bhopal Junction', city: 'Bhopal' },
  journeyDate: '2026-10-27',
  trainType: 'ORDINARY',
  trainNumber: null,
  trainName: null,
  classCode: 'II',
  adults: 1,
  children: 0,
  passengers: 1,
  distanceKm: 224,
  fare: {
    fareTableVersion: 'DEMO-FARE-2026.2',
    disclaimer: 'Illustrative demo fares only.',
    distanceKm: 224,
    trainType: 'ORDINARY',
    classCode: 'II',
    baseAdultRupees: 55,
    surchargeRupees: 0,
    perAdultPaise: 5500,
    perChildPaise: 3000,
    adults: 1,
    children: 0,
    lines: [{ label: 'Adult', quantity: 1, unitPaise: 5500, amountPaise: 5500 }],
    totalPaise: 5500,
  },
  totalPaise: 5500,
  fareTableVersion: 'DEMO-FARE-2026.2',
  paymentMethod: 'DEMO_UPI',
  qrPayload: 'RAILWAYONE-PRO-DEMO|DEMO-UTS-ABC12345',
  holdExpiresAt: null,
  validFrom: '2026-10-27T15:52:00.000Z',
  validUntil: '2026-10-27T18:29:59.000Z',
  validityRule: 'Demo unreserved ticket: valid until the end of the journey date (Asia/Kolkata).',
  paidAt: '2026-10-27T15:52:00.000Z',
  cancelledAt: null,
  refundPaise: null,
  createdAt: '2026-10-27T15:52:00.000Z',
  cancellable: true,
  demoWarning: 'Demo booking only.',
};

describe('TicketCard', () => {
  it('renders the dotted countdown and the four-row ticket details card', () => {
    const { container } = render(<TicketCard b={booking} />);

    expect(screen.getByText('Dynamic preview will close in')).toBeInTheDocument();
    const preview = screen.getByLabelText('Demo ticket preview and countdown');
    expect(preview).toHaveClass('bg-black');
    expect((preview as HTMLDivElement).style.backgroundImage).toContain('radial-gradient');
    expect(screen.getByText('INDIAN RAILWAYS')).toHaveClass('text-[12px]');
    expect(screen.getByText('भारतीय रेल')).toHaveClass('text-[12px]');
    expect(screen.getByText('INDIAN RAILWAYS').parentElement).toHaveClass('border-r', 'border-dashed');
    expect(screen.getByText('भारतीय रेल').parentElement).toHaveClass('border-l', 'border-dashed');
    expect(screen.getByText('RAILWAYONE PRO · SIMULATED DEMO · NOT OFFICIAL')).toBeInTheDocument();
    expect(screen.getByText('05:00')).toBeInTheDocument();
    expect(screen.getByText('Ticket Booking Date & Time')).toBeInTheDocument();
    expect(screen.getByText('27 Oct 2026, 21:22')).toBeInTheDocument();
    expect(screen.getByText(/^R\d{5}$/)).toBeInTheDocument();
    expect(screen.getByText('Ticket is Non-Transferable')).toBeInTheDocument();

    expect(screen.getByText('Journey Ticket')).toBeInTheDocument();
    expect(screen.getByText(/^X[2-9A-Z]{9}$/)).toBeInTheDocument();
    expect(screen.getByText('Display-only demo number')).toBeInTheDocument();
    expect(screen.getByText(`Booking reference · ${booking.bookingRef}`)).toBeInTheDocument();
    const activeBadge = screen.getByLabelText('Booking status: CONFIRMED');
    expect(activeBadge).toHaveTextContent('ACTIVE');
    expect(activeBadge).toHaveClass('inline-flex', 'items-center', 'gap-1.5', 'bg-emerald-100');
    const activeDot = activeBadge.querySelector('[aria-hidden="true"]');
    expect(activeDot?.classList.contains('bg-emerald-800')).toBe(true);
    const detailBody = container.querySelector('dl')?.parentElement;
    expect(detailBody?.classList.contains('px-4')).toBe(true);
    expect(detailBody?.classList.contains('sm:px-5')).toBe(true);
    expect(screen.getByLabelText('Ticket validity')).toHaveTextContent(/Valid from .* until/);

    expect(Array.from(container.querySelectorAll('dt')).map((label) => label.textContent)).toEqual([
      'Source', 'Destination', 'Distance (est.)', 'Passengers', 'Ticket type', 'Train type', 'Class', 'Fare',
    ]);
    expect(screen.getByText('Dewas Junction')).toBeInTheDocument();
    expect(screen.getByText('Bhopal Junction')).toBeInTheDocument();
    expect(screen.getByText('~224 km')).toBeInTheDocument();
    expect(screen.getByText('1 Adult, 0 Child')).toBeInTheDocument();
    expect(screen.getByText('JOURNEY')).toBeInTheDocument();
    expect(screen.getByText('ORDINARY')).toBeInTheDocument();
    expect(screen.getByText('SECOND')).toBeInTheDocument();
    expect(screen.getByText('₹55.00')).toBeInTheDocument();
    expect(screen.queryByText('Registered passenger mobile')).not.toBeInTheDocument();
    expect(screen.queryByText('Payment reference')).not.toBeInTheDocument();
    expect(screen.getByText('DEMO TICKET - NOT VALID FOR ACTUAL RAILWAY TRAVEL')).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'Demo ticket QR code' })).not.toBeInTheDocument();
  });

  it('expires only the display preview and leaves the confirmed booking intact', () => {
    vi.useFakeTimers();
    const view = render(<TicketCard b={booking} />);
    try {
      expect(screen.getByText('05:00')).toBeInTheDocument();

      act(() => { vi.advanceTimersByTime(5 * 60 * 1000); });

      expect(screen.getByText('00:00')).toBeInTheDocument();
      expect(screen.getByRole('status')).toHaveTextContent('Preview expired');
      expect(screen.getByLabelText('Booking status: CONFIRMED')).toHaveTextContent('ACTIVE');
      expect(screen.getByText(`Booking reference · ${booking.bookingRef}`)).toBeInTheDocument();
    } finally {
      view.unmount();
      vi.useRealTimers();
    }
  });

  it('keeps the four detail pairs safe for platform tickets with optional route data', () => {
    const platformBooking: Booking = {
      ...booking,
      type: 'PLATFORM',
      destination: null,
      trainType: null,
      distanceKm: null,
      classCode: 'PLATFORM',
    };
    render(<TicketCard b={platformBooking} />);

    expect(screen.getByText('Station')).toBeInTheDocument();
    expect(screen.getByText('Destination')).toBeInTheDocument();
    expect(screen.getByText('1 Person')).toBeInTheDocument();
    expect(screen.getAllByText('PLATFORM')).toHaveLength(2);
    expect(screen.getAllByText('—')).toHaveLength(3);
    expect(screen.getByText('₹55.00')).toBeInTheDocument();
  });
});
