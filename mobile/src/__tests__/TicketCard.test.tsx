import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Text } from 'react-native';
import { TicketCard } from '../components/TicketCard';
import type { Booking } from '../types';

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
    classCode: 'II',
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

function flattenText(value: unknown): string {
  if (Array.isArray(value)) return value.map(flattenText).join('');
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (value && typeof value === 'object' && 'props' in value) return flattenText((value as { props?: { children?: unknown } }).props?.children);
  return '';
}

function textContent(renderer: ReactTestRenderer.ReactTestRenderer) {
  return renderer.root.findAllByType(Text).map((text) => flattenText(text.props.children)).join(' ');
}

describe('mobile web-parity demo ticket card', () => {
  it('shows the time-limited demo ticket, matching web labels and booking details without a QR code', async () => {
    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => { renderer = ReactTestRenderer.create(<TicketCard booking={booking} />); });

    const content = textContent(renderer);
    expect(content).toContain('RAILWAYONE PRO · SIMULATED DEMO · NOT OFFICIAL');
    expect(content).toContain('Dynamic preview will close in');
    expect(content).toContain('05:00');
    expect(content).toContain('TICKET BOOKING DATE & TIME');
    expect(content).toContain('TICKET IS NON-TRANSFERABLE');
    expect(content).toContain('Journey Ticket');
    expect(content).toContain('Display-only demo number');
    expect(content).toContain(`Booking reference · ${booking.bookingRef}`);
    expect(content).toContain('ACTIVE');
    expect(content).toContain('Dewas Junction');
    expect(content).toContain('Bhopal Junction');
    expect(content).toContain('~224 km');
    expect(content).toContain('1 Adult, 0 Child');
    expect(content).toContain('JOURNEY');
    expect(content).toContain('ORDINARY');
    expect(content).toContain('SECOND');
    expect(content).toContain('₹55.00');
    expect(content).toContain('DEMO TICKET - NOT VALID FOR ACTUAL RAILWAY TRAVEL');
    expect(renderer.root.findAll((node) => node.props.accessibilityLabel === `Demo ticket ${booking.bookingRef}`).length).toBeGreaterThan(0);
    await ReactTestRenderer.act(async () => { renderer.unmount(); });
  });

  it('handles platform ticket details and pending status', async () => {
    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(<TicketCard booking={{ ...booking, type: 'PLATFORM', status: 'PENDING_PAYMENT', destination: null, trainType: null, classCode: 'PLATFORM', distanceKm: null, holdExpiresAt: '2026-10-27T15:55:00.000Z' }} />);
    });

    const content = textContent(renderer);
    expect(content).toContain('Platform Ticket');
    expect(content).toContain('Station');
    expect(content).toContain('1 Person');
    expect(content).toContain('PAYMENT PENDING');
    expect(content).toContain('Payment hold ends');
    expect(content).toContain('PLATFORM');
    expect(content).toContain('—');
    await ReactTestRenderer.act(async () => { renderer.unmount(); });
  });
});
