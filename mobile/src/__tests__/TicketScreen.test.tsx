import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { TicketScreen } from '../screens/BookingScreens';
import { api } from '../api';
import type { Booking } from '../types';

const mockNavigate = jest.fn();
const mockReplace = jest.fn();
const mockBooking = {
  id: 'booking-1', bookingRef: 'DEMO-UTS-ABC12345', type: 'UNRESERVED', status: 'CONFIRMED',
  source: { code: 'DWA', name: 'Dewas Junction', city: 'Dewas' },
  destination: { code: 'BPL', name: 'Bhopal Junction', city: 'Bhopal' },
  journeyDate: '2026-10-27', trainType: 'ORDINARY', trainNumber: null, trainName: null, classCode: 'II',
  adults: 1, children: 0, passengers: 1, distanceKm: 224,
  fare: { fareTableVersion: 'demo-v1', disclaimer: 'Demo fare only.', classCode: 'II', perAdultPaise: 5500, perChildPaise: 3000, adults: 1, children: 0, lines: [], totalPaise: 5500 }, totalPaise: 5500, fareTableVersion: 'demo-v1',
  paymentMethod: 'DEMO_UPI', qrPayload: 'DEMO-QR-PAYLOAD', holdExpiresAt: null,
  validFrom: '2026-10-27T15:52:00.000Z', validUntil: '2026-10-27T18:29:59.000Z',
  validityRule: 'Demo only', paidAt: '2026-10-27T15:52:00.000Z', cancelledAt: null, refundPaise: null,
  createdAt: '2026-10-27T15:52:00.000Z', cancellable: true, demoWarning: 'Demo booking only.',
} as Booking;

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate, replace: mockReplace, canGoBack: () => true, goBack: jest.fn() }),
  useRoute: () => ({ params: { bookingId: 'booking-1', isNew: true } }),
}));
jest.mock('../AuthContext', () => ({
  useAuth: () => ({ user: { id: 'user-1', name: 'Maya Kumari', phone: '9876543210' }, refresh: jest.fn(async () => undefined) }),
}));
jest.mock('../OfflineSyncContext', () => ({ useOfflineSync: () => ({ submit: jest.fn(), revision: 0 }) }));
jest.mock('../offlineQueue', () => ({
  readCachedBookingResponse: jest.fn(async () => null),
  readCachedStations: jest.fn(async () => []),
  writeCachedBookingResponse: jest.fn(async () => undefined),
  writeCachedStations: jest.fn(async () => undefined),
}));
jest.mock('../api', () => ({
  api: jest.fn(async () => ({ booking: mockBooking })),
  isTemporaryApiFailure: () => false,
  messageOf: (error: unknown) => error instanceof Error ? error.message : String(error),
}));

function flattenText(value: unknown): string {
  if (Array.isArray(value)) return value.map(flattenText).join('');
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (value && typeof value === 'object' && 'props' in value) return flattenText((value as { props?: { children?: unknown } }).props?.children);
  return '';
}

function textContent(renderer: ReactTestRenderer.ReactTestRenderer) {
  return renderer.root.findAllByType(Text).map((text) => flattenText(text.props.children)).join(' ');
}

async function flush() {
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
}

describe('mobile ticket booked confirmation UI', () => {
  it('shows the web-style ticket card and new-booking confirmation after checkout', async () => {
    jest.mocked(api).mockClear();
    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(
        <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 24, right: 0, bottom: 0, left: 0 } }}>
          <TicketScreen />
        </SafeAreaProvider>,
      );
      await flush();
    });

    const content = textContent(renderer);
    expect(api).toHaveBeenCalledWith('/bookings/booking-1');
    expect(content).toContain('Booking Details');
    expect(content).toContain('Mobile: ••••••3210');
    expect(content).toContain('Thank you, Maya. Your simulated booking is confirmed.');
    expect(content).toContain('Journey Ticket');
    expect(content).toContain('Display-only demo number');
    expect(content).toContain('DEMO TICKET - NOT VALID FOR ACTUAL RAILWAY TRAVEL');
    expect(content).not.toContain('DEMO-QR-PAYLOAD');
    await ReactTestRenderer.act(async () => { renderer.unmount(); });
  });
});
