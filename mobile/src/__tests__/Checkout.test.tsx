import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Text } from 'react-native';
import { CheckoutScreen } from '../screens/BookingScreens';
import { api } from '../api';

jest.mock('@react-navigation/native', () => {
  const ReactModule = require('react');
  return {
    useNavigation: () => ({ navigate: jest.fn(), replace: jest.fn(), canGoBack: () => true, goBack: jest.fn() }),
    useRoute: () => ({ params: { bookingId: 'booking-1' } }),
    useFocusEffect: (callback: () => void) => ReactModule.useEffect(callback, [callback]),
  };
});
jest.mock('../AuthContext', () => ({ useAuth: () => ({ user: { walletBalancePaise: 50_000 }, refresh: jest.fn() }) }));
jest.mock('../OfflineSyncContext', () => ({ useOfflineSync: () => ({ online: true, onlineAuthenticated: true, submit: jest.fn() }) }));
jest.mock('../api', () => ({
  api: jest.fn(async (path: string) => {
    if (path === '/bookings/booking-1') return { booking: {
      id: 'booking-1', bookingRef: 'DEMO-UTS-ABCDEFGH', type: 'UNRESERVED', status: 'PENDING_PAYMENT',
      source: { code: 'BKG', name: 'Banka Ghat', city: 'Patna' },
      destination: { code: 'PNBE', name: 'Patna Junction', city: 'Patna' },
      journeyDate: '2026-12-17', trainType: 'ORDINARY', trainNumber: null, trainName: null, classCode: 'II',
      adults: 1, children: 0, passengers: 1, distanceKm: 12, fare: { totalPaise: 1000, lines: [] }, totalPaise: 1000,
      fareTableVersion: 'test-v1', paymentMethod: null, qrPayload: null, holdExpiresAt: null,
      validFrom: null, validUntil: null, validityRule: 'Demo only', paidAt: null, cancelledAt: null,
      refundPaise: null, createdAt: '2026-12-17T00:00:00.000Z', cancellable: false, demoWarning: 'Demo only',
    } };
    if (path.startsWith('/wallet')) return { balancePaise: 50_000, transactions: [], meta: { total: 0 } };
    return {};
  }),
  isTemporaryApiFailure: () => false,
  messageOf: (error: unknown) => error instanceof Error ? error.message : String(error),
}));

function flattenText(value: unknown): string {
  if (Array.isArray(value)) return value.map(flattenText).join(' ');
  return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
}

function textContent(node: ReactTestRenderer.ReactTestInstance) {
  return node.findAllByType(Text).map((text) => flattenText(text.props.children)).join(' ');
}

function findPressable(renderer: ReactTestRenderer.ReactTestRenderer, predicate: (node: ReactTestRenderer.ReactTestInstance) => boolean) {
  const match = renderer.root.findAll(predicate)[0];
  if (!match) throw new Error('Could not find matching Pressable');
  return match;
}

async function flush() {
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
}

describe('mobile screenshot-matched checkout', () => {
  it('renders the Make Payment summary, three selected states, discount, and method-specific CTA', async () => {
    jest.mocked(api).mockClear();
    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(<CheckoutScreen />);
      await flush();
    });

    expect(textContent(renderer.root)).toContain('Make Payment');
    expect(textContent(renderer.root)).toContain('BKG');
    expect(textContent(renderer.root)).toContain('PNBE');
    expect(textContent(renderer.root)).toContain('₹10');

    const wallet = findPressable(renderer, (node) => node.props.accessibilityRole === 'radio' && String(node.props.accessibilityLabel).startsWith('R-Wallet'));
    const upi = findPressable(renderer, (node) => node.props.accessibilityRole === 'radio' && node.props.accessibilityLabel === 'UPI');
    const other = findPressable(renderer, (node) => node.props.accessibilityRole === 'radio' && node.props.accessibilityLabel === 'Other Payment Methods');
    expect(wallet.props.accessibilityState.selected).toBe(false);
    expect(upi.props.accessibilityState.selected).toBe(false);
    expect(other.props.accessibilityState.selected).toBe(false);

    await ReactTestRenderer.act(async () => { wallet.props.onPress(); });
    expect(wallet.props.accessibilityState.selected).toBe(true);
    expect(textContent(renderer.root)).toContain('Pay Using R-Wallet');
    expect(textContent(renderer.root)).not.toContain('Discount Applied: 3%');

    await ReactTestRenderer.act(async () => { upi.props.onPress(); });
    expect(textContent(renderer.root)).toContain('Pay Using UPI');
    expect(textContent(renderer.root)).toContain('Discount Applied: 3%');
    expect(textContent(renderer.root)).toContain('₹9.70');
    const upiCta = findPressable(renderer, (node) => node.props.accessibilityRole === 'button' && textContent(node).includes('Pay Using UPI'));
    await ReactTestRenderer.act(async () => { upiCta.props.onPress(); });
    expect(textContent(renderer.root)).toContain('Sandbox UPI');
    expect(textContent(renderer.root)).toContain('UPI ID (sandbox)');

    const closeDetails = findPressable(renderer, (node) => node.props.accessibilityRole === 'button' && node.props.accessibilityLabel === 'Close payment details');
    await ReactTestRenderer.act(async () => { closeDetails.props.onPress(); });
    await ReactTestRenderer.act(async () => { other.props.onPress(); });
    expect(textContent(renderer.root)).toContain('Pay Using Other Payment Methods');
    const otherCta = findPressable(renderer, (node) => node.props.accessibilityRole === 'button' && textContent(node).includes('Pay Using Other Payment Methods'));
    await ReactTestRenderer.act(async () => { otherCta.props.onPress(); });
    expect(textContent(renderer.root)).toContain('Sandbox card');
  });
});
