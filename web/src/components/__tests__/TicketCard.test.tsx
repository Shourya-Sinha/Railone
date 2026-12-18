import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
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
  paidAt: '2026-10-27T15:52:00.000Z',
  cancelledAt: null,
  refundPaise: null,
  createdAt: '2026-10-27T15:52:00.000Z',
  cancellable: true,
  demoWarning: 'Demo booking only.',
};

describe('TicketCard', () => {
  it('shows the booking time, countdown, route, passenger/fare details, UIN and validity', () => {
    render(<TicketCard b={booking} />);

    expect(screen.getByText('Dynamic preview · countdown')).toBeInTheDocument();
    expect(screen.getByText('05:00')).toBeInTheDocument();
    expect(screen.getByText('Ticket booking date & time')).toBeInTheDocument();
    expect(screen.getByText('27 Oct 2026, 21:22')).toBeInTheDocument();
    expect(screen.getByText('Journey Ticket')).toBeInTheDocument();
    expect(screen.getByText('Dewas Junction')).toBeInTheDocument();
    expect(screen.getByText('Bhopal Junction')).toBeInTheDocument();
    expect(screen.getByText('~224 km')).toBeInTheDocument();
    expect(screen.getByText('1 Adult, 0 Child')).toBeInTheDocument();
    expect(screen.getByText('JOURNEY')).toBeInTheDocument();
    expect(screen.getByText('ORDINARY')).toBeInTheDocument();
    expect(screen.getByText('SECOND')).toBeInTheDocument();
    expect(screen.getByText('₹55.00')).toBeInTheDocument();
    expect(screen.getByText('Demo UPI')).toBeInTheDocument();
    expect(screen.getByText('Booking UIN')).toBeInTheDocument();
    expect(screen.getAllByText('DEMO-UTS-ABC12345').length).toBeGreaterThan(0);
    expect(screen.getByText(/Valid until/)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Sample QR code' })).toBeInTheDocument();
    expect(screen.getByText('ACTIVE')).toBeInTheDocument();
  });
});
