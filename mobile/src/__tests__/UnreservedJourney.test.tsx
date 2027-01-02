import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Alert, Text } from 'react-native';
import { JourneyScreen } from '../screens/BookingScreens';

const mockNavigate = jest.fn();
const mockOfflineStatus = { online: true, onlineAuthenticated: true };
const mockQuoteRequestFails = { value: false };

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate, canGoBack: () => true, goBack: jest.fn() }),
  useRoute: () => ({ params: {} }),
  useFocusEffect: () => undefined,
}));
jest.mock('../OfflineSyncContext', () => {
  const submit = jest.fn();
  return {
    useOfflineSync: () => ({ ...mockOfflineStatus, submit }),
    __mockSubmit: submit,
  };
});
const mockSubmit = (jest.requireMock('../OfflineSyncContext') as { __mockSubmit: jest.Mock }).__mockSubmit;
jest.mock('../offlineQueue', () => ({
  readCachedStations: jest.fn(async () => []),
  writeCachedStations: jest.fn(async () => undefined),
  readCachedFareQuote: jest.fn(async () => null),
  writeCachedFareQuote: jest.fn(async () => undefined),
  writeCachedWalletBalance: jest.fn(async () => undefined),
}));
jest.mock('../api', () => ({
  api: jest.fn(async (path: string, options?: { body?: Record<string, unknown> }) => {
    if (path === '/fares/quote' && mockQuoteRequestFails.value) throw new Error('Network unavailable');
    if (path.startsWith('/stations')) {
      return { results: [
        { code: 'BKG', name: 'Banka Ghat', city: 'Patna', state: 'Bihar' },
        { code: 'PNBE', name: 'Patna Junction', city: 'Patna', state: 'Bihar' },
      ] };
    }
    const body = options?.body ?? {};
    const type = body.trainType as string;
    const adultPaise = type === 'ORDINARY' ? 1000 : type === 'SUPERFAST' ? 5000 : 3500;
    const adults = Number(body.adults ?? 1);
    const children = Number(body.children ?? 0);
    return { quote: {
      fareTableVersion: 'test-v1', disclaimer: 'Test fare only', trainType: type, classCode: 'II',
      perAdultPaise: adultPaise, perChildPaise: Math.round(adultPaise / 2), adults, children,
      lines: [{ label: `${type} adult`, quantity: adults, unitPaise: adultPaise, amountPaise: adultPaise * adults }],
      totalPaise: adultPaise * adults + Math.round(adultPaise / 2) * children,
    } };
  }),
  isTemporaryApiFailure: () => mockQuoteRequestFails.value,
  messageOf: (error: unknown) => error instanceof Error ? error.message : String(error),
}));

function textContent(node: ReactTestRenderer.ReactTestInstance) {
  return node.findAllByType(Text).map((text) => typeof text.props.children === 'string' ? text.props.children : '').join(' ');
}

function findPressable(renderer: ReactTestRenderer.ReactTestRenderer, predicate: (node: ReactTestRenderer.ReactTestInstance) => boolean) {
  const match = renderer.root.findAll(predicate)[0];
  if (!match) throw new Error('Could not find matching pressable');
  return match;
}

async function flush() {
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
}

describe('mobile Unreserved booking details', () => {
  beforeEach(() => {
    mockOfflineStatus.online = true;
    mockOfflineStatus.onlineAuthenticated = true;
    mockQuoteRequestFails.value = false;
    mockNavigate.mockClear();
    mockSubmit.mockReset();
    jest.clearAllMocks();
  });

  it('defaults to Mail/Express and updates the fare after choosing Ordinary or Superfast', async () => {
    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(<JourneyScreen />);
      await flush();
    });

    const continueButton = renderer.root.findAll((node) => node.props.accessibilityRole === 'button' && textContent(node).includes('Continue to passengers'))[0];
    expect(continueButton).toBeDefined();
    await ReactTestRenderer.act(async () => {
      continueButton!.props.onPress();
      await flush();
    });

    expect(renderer.root.findAllByType(Text).some((node) => node.props.children === 'MAIL/EXP')).toBe(true);
    expect(renderer.root.findAllByType(Text).some((node) => node.props.children === '₹35')).toBe(true);

    const ordinary = findPressable(renderer, (node) => node.props.accessibilityRole === 'radio' && textContent(node).includes('ORDINARY'));
    await ReactTestRenderer.act(async () => {
      ordinary.props.onPress();
      await flush();
    });
    expect(renderer.root.findAllByType(Text).some((node) => node.props.children === '₹10')).toBe(true);
    const returnWarning = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const returnButton = findPressable(renderer, (node) => node.props.accessibilityRole === 'radio' && textContent(node).includes('RETURN'));
    ReactTestRenderer.act(() => { returnButton.props.onPress(); });
    expect(returnWarning).toHaveBeenCalledWith('', 'Return ticket allowed only for suburban routes', [{ text: 'OK' }]);
    returnWarning.mockRestore();

    const others = renderer.root.findAll((node) => node.props.accessibilityLabel === 'Others')[0];
    expect(others).toBeDefined();
    await ReactTestRenderer.act(async () => { others!.props.onPress(); });
    const superfastOption = findPressable(renderer, (node) => node.props.accessibilityRole === 'button' && textContent(node).includes('SUPERFAST'));
    await ReactTestRenderer.act(async () => {
      superfastOption.props.onPress();
      await flush();
    });

    expect(renderer.root.findAllByType(Text).some((node) => node.props.children === 'SUPERFAST')).toBe(true);
    expect(renderer.root.findAllByType(Text).some((node) => node.props.children === '₹50')).toBe(true);
  });

  it('uses a cached route estimate offline and passes its total for local wallet reservation', async () => {
    mockOfflineStatus.online = false;
    mockOfflineStatus.onlineAuthenticated = false;
    mockQuoteRequestFails.value = true;
    const cachedQuote = {
      fareTableVersion: 'cached-v1', disclaimer: 'Saved demo estimate', trainType: 'EXPRESS', classCode: 'II',
      perAdultPaise: 2_100, perChildPaise: 1_050, adults: 1, children: 0,
      lines: [{ label: 'Adult', quantity: 1, unitPaise: 2_100, amountPaise: 2_100 }], totalPaise: 2_100,
    };
    const readCachedFareQuote = (jest.requireMock('../offlineQueue') as { readCachedFareQuote: jest.Mock }).readCachedFareQuote;
    readCachedFareQuote.mockResolvedValueOnce(cachedQuote);
    mockSubmit.mockResolvedValueOnce({ state: 'PENDING', mutation: { id: 'draft-1' } });

    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(<JourneyScreen />);
      await flush();
    });
    const proceed = findPressable(renderer, (node) => node.props.accessibilityRole === 'button' && textContent(node).includes('Continue to passengers'));
    await ReactTestRenderer.act(async () => { proceed.props.onPress(); await flush(); await flush(); await flush(); });

    expect(readCachedFareQuote).toHaveBeenCalledWith({ type: 'UNRESERVED', from: 'BKG', to: 'PNBE', trainType: 'EXPRESS' });
    expect(textContent(renderer.root)).toContain('₹21');
    const acknowledgement = findPressable(renderer, (node) => node.props.accessibilityRole === 'checkbox' && textContent(node).includes('I understand this prototype creates a simulated journey booking.'));
    await ReactTestRenderer.act(async () => { acknowledgement.props.onPress(); });
    const bookNow = findPressable(renderer, (node) => node.props.accessibilityRole === 'button' && textContent(node).includes('Book Now'));
    expect(bookNow.props.disabled).toBe(false);
    await ReactTestRenderer.act(async () => { bookNow.props.onPress(); await flush(); });

    expect(mockSubmit).toHaveBeenCalledWith(
      'BOOKING_UNRESERVED',
      expect.objectContaining({ from: 'BKG', to: 'PNBE', trainType: 'EXPRESS', adults: 1, children: 0 }),
      { estimatedTotalPaise: 2_100 },
    );
    expect(mockNavigate).not.toHaveBeenCalledWith('Checkout', expect.anything());
  });

  it('requires the prototype acknowledgement, then sends Book Now straight to checkout', async () => {
    mockNavigate.mockClear();
    mockSubmit.mockReset();
    mockSubmit.mockResolvedValueOnce({ state: 'SYNCED', data: { booking: { id: 'booking-1' } } });
    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(<JourneyScreen />);
      await flush();
    });

    const proceed = findPressable(renderer, (node) => node.props.accessibilityRole === 'button' && textContent(node).includes('Continue to passengers'));
    await ReactTestRenderer.act(async () => { proceed.props.onPress(); await flush(); await flush(); await flush(); });
    const bookNow = findPressable(renderer, (node) => node.props.accessibilityRole === 'button' && textContent(node).includes('Book Now'));
    expect(bookNow.props.disabled).toBe(true);

    const acknowledgement = findPressable(renderer, (node) => node.props.accessibilityRole === 'checkbox' && textContent(node).includes('I understand this prototype creates a simulated journey booking.'));
    await ReactTestRenderer.act(async () => { acknowledgement.props.onPress(); await flush(); });
    const enabledBookNow = findPressable(renderer, (node) => node.props.accessibilityRole === 'button' && textContent(node).includes('Book Now'));
    expect(enabledBookNow.props.disabled).toBe(false);
    await ReactTestRenderer.act(async () => { enabledBookNow.props.onPress(); await flush(); });

    expect(mockSubmit).toHaveBeenCalledWith(
      'BOOKING_UNRESERVED',
      expect.objectContaining({ from: 'BKG', to: 'PNBE', trainType: 'EXPRESS', adults: 1, children: 0 }),
      { estimatedTotalPaise: 3500 },
    );
    expect(mockNavigate).toHaveBeenCalledWith('Checkout', { bookingId: 'booking-1' });
  });
});
