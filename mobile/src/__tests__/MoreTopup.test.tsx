import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { MoreScreen } from '../screens/MoreScreen';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate, goBack: jest.fn() }),
}));
jest.mock('../AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'user-1', name: 'Demo User', walletBalancePaise: 2300 },
    logout: jest.fn(async () => undefined),
    refresh: jest.fn(async () => undefined),
  }),
}));
jest.mock('../OfflineSyncContext', () => ({ useOfflineSync: () => ({ mutations: [] }) }));

function findPressable(renderer: ReactTestRenderer.ReactTestRenderer, label: (value: string) => boolean) {
  const match = renderer.root.findAll((node) => node.props.accessibilityRole === 'button' && label(String(node.props.accessibilityLabel ?? '')))[0];
  if (!match) throw new Error('Could not find matching drawer action');
  return match;
}

describe('menu Add Money overlay', () => {
  beforeEach(() => mockNavigate.mockClear());

  it('opens the amount sheet over the still-open drawer instead of dismissing the menu', async () => {
    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(
        <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 24, right: 0, bottom: 0, left: 0 } }}>
          <MoreScreen visible />
        </SafeAreaProvider>,
      );
    });

    const addMoney = findPressable(renderer, (label) => label.startsWith('R-Wallet balance'));
    await ReactTestRenderer.act(async () => { addMoney.props.onPress(); });

    expect(findPressable(renderer, (label) => label === 'Close menu')).toBeTruthy();
    expect(findPressable(renderer, (label) => label === 'Close Add Money')).toBeTruthy();
    expect(renderer.root.findAll((node) => node.props.accessibilityLabel === 'Enter amount in rupees').length).toBeGreaterThan(0);
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});
