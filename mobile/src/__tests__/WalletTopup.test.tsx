import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Alert, Text } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { api } from '../api';
import { readOfflineDemoWalletCredits } from '../offlineQueue';
import { WalletTopupScreen } from '../screens/WalletTopupScreen';

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ goBack: jest.fn(), navigate: jest.fn() }),
}));
jest.mock('../AuthContext', () => ({ useAuth: () => ({ user: { id: 'user-1', walletBalancePaise: 0 }, refresh: jest.fn(async () => undefined) }) }));
jest.mock('../api', () => ({
  api: jest.fn(async () => ({ balancePaise: 73_000, txnRef: 'DEMO-TOPUP-1' })),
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
  if (!match) throw new Error('Could not find matching payment control');
  return match;
}

async function flush() {
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
}

describe('mobile Add Money sandbox flow', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
  });

  it('uses an entered amount and enforces the sandbox top-up limits', async () => {
    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => { renderer = ReactTestRenderer.create(<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 24, right: 0, bottom: 0, left: 0 } }}><WalletTopupScreen /></SafeAreaProvider>); });

    const amountInput = renderer.root.findAll((node) => node.props.accessibilityLabel === 'Enter amount in rupees' && typeof node.props.onChangeText === 'function')[0];
    expect(amountInput).toBeTruthy();
    await ReactTestRenderer.act(async () => { amountInput.props.onChangeText('1250'); });
    const add = findPressable(renderer, (node) => node.props.accessibilityRole === 'button' && textContent(node).trim() === 'Add');
    await ReactTestRenderer.act(async () => { add.props.onPress(); });
    expect(textContent(renderer.root)).toContain('Pay ₹ 1,250.00');
  });

  it('adds account-scoped offline demo credits locally without calling the wallet API', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 24, right: 0, bottom: 0, left: 0 } }}><WalletTopupScreen /></SafeAreaProvider>);
    });
    const amountInput = renderer.root.findAll((node) => node.props.accessibilityLabel === 'Enter amount in rupees' && typeof node.props.onChangeText === 'function')[0];
    await ReactTestRenderer.act(async () => { amountInput.props.onChangeText('500'); });
    const localAdd = findPressable(renderer, (node) => node.props.accessibilityRole === 'button' && textContent(node).includes('Add offline demo credits'));
    await ReactTestRenderer.act(async () => { localAdd.props.onPress(); await flush(); });

    expect(api).not.toHaveBeenCalled();
    await expect(readOfflineDemoWalletCredits('user-1')).resolves.toMatchObject([
      expect.objectContaining({ amountPaise: 50_000 }),
    ]);
    expect(alert).toHaveBeenCalledWith(
      'Offline demo credits added',
      expect.stringContaining('device only'),
      expect.any(Array),
    );
    alert.mockRestore();
  });

  it('selects an amount, shows Make Payment, then reaches UPI method selection and submits only the sandbox API method', async () => {
    jest.mocked(api).mockClear();
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => { renderer = ReactTestRenderer.create(<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 24, right: 0, bottom: 0, left: 0 } }}><WalletTopupScreen /></SafeAreaProvider>); });

    expect(textContent(renderer.root)).toContain('Add Money');
    const preset = findPressable(renderer, (node) => node.props.accessibilityRole === 'button' && node.props.accessibilityLabel === 'Add ₹500');
    await ReactTestRenderer.act(async () => { preset.props.onPress(); });
    const add = findPressable(renderer, (node) => node.props.accessibilityRole === 'button' && textContent(node).trim() === 'Add');
    await ReactTestRenderer.act(async () => { add.props.onPress(); });

    expect(textContent(renderer.root)).toContain('Make Payment');
    expect(textContent(renderer.root)).toContain('Pay ₹ 500.00');
    const payUsingUpi = findPressable(renderer, (node) => node.props.accessibilityRole === 'button' && textContent(node).includes('Pay Using UPI'));
    await ReactTestRenderer.act(async () => { payUsingUpi.props.onPress(); });

    expect(textContent(renderer.root)).toContain('Payment Methods');
    expect(textContent(renderer.root)).toContain('Pay by any UPI App');
    expect(textContent(renderer.root)).toContain('Pay by UPI QR');
    expect(textContent(renderer.root)).toContain('BHIM');
    expect(textContent(renderer.root)).toContain('sandbox simulation');

    const simulate = findPressable(renderer, (node) => node.props.accessibilityRole === 'button' && textContent(node).includes('Simulate Pay by any UPI App'));
    await ReactTestRenderer.act(async () => { simulate.props.onPress(); await flush(); });
    expect(api).toHaveBeenCalledWith('/wallet/topup', {
      method: 'POST',
      body: { amountRupees: 500, payment: { method: 'DEMO_UPI', upiId: 'success@demoupi' } },
    });
    expect(alert).toHaveBeenCalledWith('Demo top-up complete', expect.stringContaining('No real money was moved.'), expect.any(Array));
    alert.mockRestore();
  });
});
