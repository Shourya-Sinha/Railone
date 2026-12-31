import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Alert, Text } from 'react-native';
import { JourneyScreen } from '../screens/BookingScreens';

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn(), canGoBack: () => true, goBack: jest.fn() }),
  useRoute: () => ({ params: {} }),
  useFocusEffect: () => undefined,
}));
jest.mock('../OfflineSyncContext', () => ({
  useOfflineSync: () => ({ online: true, onlineAuthenticated: true, submit: jest.fn() }),
}));
jest.mock('../offlineQueue', () => ({
  readCachedStations: jest.fn(async () => []),
  writeCachedStations: jest.fn(async () => undefined),
}));
jest.mock('../api', () => ({
  api: jest.fn(async (path: string, options?: { body?: Record<string, unknown> }) => {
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
  isTemporaryApiFailure: () => false,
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
});
