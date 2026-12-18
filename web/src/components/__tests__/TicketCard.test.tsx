import { describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import type { Booking, BookingPayment } from '@/lib/types';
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

const payment: BookingPayment = {
  txnRef: 'DTXNABC123PQRST',
  method: 'DEMO_UPI',
  createdAt: '2026-10-27T15:52:00.000Z',
  instrument: 'Demo UPI',
  vpa: 'su***@demoupi',
  last4: null,
};

describe('TicketCard', () => {
  it('shows the booking time, countdown, route, passenger/fare details, UIN and validity', () => {
    render(<TicketCard b={booking} payment={payment} passengerPhone="9876543210" />);

    expect(screen.getByText('Dynamic preview will close in')).toBeInTheDocument();
    const preview = screen.getByLabelText('Demo ticket preview and countdown');
    expect(preview).toHaveClass('bg-black');
    expect((preview as HTMLDivElement).style.backgroundImage).toContain('radial-gradient');
    expect(screen.getByText('भारतीय रेल')).toBeInTheDocument();
    expect(screen.getByText('INDIAN RAILWAY')).toBeInTheDocument();
    expect(screen.getByText('भारतीय रेल').parentElement).toHaveClass('border-r', 'border-dashed');
    expect(screen.getByText('INDIAN RAILWAY').parentElement).toHaveClass('border-l', 'border-dashed');
    expect(screen.getByText('RAILWAYONE PRO · SIMULATED DEMO · NOT OFFICIAL')).toBeInTheDocument();
    expect(screen.getByText('05:00')).toBeInTheDocument();
    expect(screen.getByText('Ticket Booking Date & Time')).toBeInTheDocument();
    expect(screen.getByText('27 Oct 2026, 21:22')).toBeInTheDocument();
    expect(screen.getByText(/^R\d{5}$/)).toBeInTheDocument();
    expect(screen.getByText('Ticket is Non-Transferable')).toBeInTheDocument();
    expect(screen.getByText('Journey Ticket')).toBeInTheDocument();
    expect(screen.getByText(/^X[2-9A-Z]{9}$/)).toBeInTheDocument();
    expect(screen.getByText('Dewas Junction')).toBeInTheDocument();
    expect(screen.getByText('Bhopal Junction')).toBeInTheDocument();
    expect(screen.getByText('~224 km')).toBeInTheDocument();
    expect(screen.getByText('1 Adult, 0 Child')).toBeInTheDocument();
    expect(screen.getByText('JOURNEY')).toBeInTheDocument();
    expect(screen.getByText('ORDINARY')).toBeInTheDocument();
    expect(screen.getByText('SECOND')).toBeInTheDocument();
    expect(screen.getByText('₹55.00')).toBeInTheDocument();
    expect(screen.getByText('Demo UPI')).toBeInTheDocument();
    expect(screen.getByText('Registered passenger mobile')).toBeInTheDocument();
    expect(screen.getByText('9876543210')).toBeInTheDocument();
    expect(screen.getByText('Payment reference')).toBeInTheDocument();
    expect(screen.getByText('DTXNABC123PQRST')).toBeInTheDocument();
    expect(screen.getByText('su***@demoupi')).toBeInTheDocument();
    expect(screen.getByText('Persisted booking reference')).toBeInTheDocument();
    expect(screen.getAllByText('DEMO-UTS-ABC12345').length).toBeGreaterThan(0);
    expect(screen.getByText(/Valid from .* until/)).toBeInTheDocument();
    expect(screen.getByText(booking.validityRule)).toBeInTheDocument();
    expect(screen.getByText('DEMO TICKET - NOT VALID FOR ACTUAL RAILWAY TRAVEL')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Demo ticket QR code' })).toBeInTheDocument();
    expect(screen.getByText('ACTIVE')).toBeInTheDocument();
    expect(screen.getByText('Booking status')).toBeInTheDocument();
    expect(screen.getAllByText('CONFIRMED').length).toBeGreaterThan(0);
  });

  it('expires only the display preview after five minutes and handles absent optional data', () => {
    vi.useFakeTimers();
    const view = render(<TicketCard b={booking} />);
    try {
      expect(screen.getByText('05:00')).toBeInTheDocument();
      expect(screen.getByText('Not provided')).toBeInTheDocument();
      expect(screen.queryByText('Payment reference')).not.toBeInTheDocument();

      act(() => { vi.advanceTimersByTime(5 * 60 * 1000); });

      expect(screen.getByText('00:00')).toBeInTheDocument();
      expect(screen.getByRole('status')).toHaveTextContent('Preview expired');
      expect(screen.getAllByText('CONFIRMED').length).toBeGreaterThan(0);
    } finally {
      view.unmount();
      vi.useRealTimers();
    }
  });
});
