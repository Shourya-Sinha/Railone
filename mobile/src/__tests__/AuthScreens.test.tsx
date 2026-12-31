import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Text, TextInput } from 'react-native';
import { useAuth } from '../AuthContext';
import { LoginScreen, RegisterScreen } from '../screens/AuthScreens';

jest.mock('../AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../api', () => ({
  ApiError: class ApiError extends Error { status = 500; },
  api: jest.fn(async () => ({})),
  messageOf: (error: unknown) => error instanceof Error ? error.message : String(error),
}));
jest.mock('../biometricAuth', () => ({
  getDeviceBiometry: jest.fn(async () => null),
  hasBiometricMpin: jest.fn(async () => false),
  saveBiometricMpin: jest.fn(async () => true),
  unlockBiometricMpin: jest.fn(async () => null),
  clearBiometricMpin: jest.fn(async () => undefined),
}));
jest.mock('../offlineQueue', () => ({ readCachedStations: jest.fn(async () => []), writeCachedStations: jest.fn(async () => undefined) }));
jest.mock('../config', () => ({ getApiBaseUrl: () => 'https://demo.example/api', saveApiBaseUrl: jest.fn(async () => 'https://demo.example/api') }));

const mockedUseAuth = jest.mocked(useAuth);
const rememberedAccount = { phone: '9876543210', name: 'Indrajeet Kumar' };
const makeAuthValue = (account: typeof rememberedAccount | null) => ({
  user: null,
  unread: 0,
  loading: false,
  onlineAuthenticated: false,
  rememberedAccount: account,
  login: jest.fn(async () => undefined),
  loginMpin: jest.fn(async () => undefined),
  register: jest.fn(async () => undefined),
  requestPhoneOtp: jest.fn(async () => undefined),
  registerPhone: jest.fn(async () => undefined),
  resetMpin: jest.fn(async () => undefined),
  logout: jest.fn(async () => undefined),
  refresh: jest.fn(async () => undefined),
  updateUser: jest.fn(),
});

async function renderLogin() {
  const navigation = { navigate: jest.fn() };
  let renderer!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(
      <LoginScreen navigation={navigation as never} route={{ key: 'Login', name: 'Login' } as never} />,
    );
  });
  return renderer;
}

function phoneFields(renderer: ReactTestRenderer.ReactTestRenderer) {
  return renderer.root.findAllByType(TextInput).filter((field) => field.props.keyboardType === 'phone-pad');
}

function tapTextButton(renderer: ReactTestRenderer.ReactTestRenderer, label: string) {
  const button = renderer.root.findAll((node) =>
    node.props.accessibilityRole === 'button' && node.findAllByType(Text).some((text) => text.props.children === label),
  )[0];
  if (!button) throw new Error(`Could not find button: ${label}`);
  ReactTestRenderer.act(() => button.props.onPress());
}

describe('native mPIN sign-in', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedUseAuth.mockReturnValue(makeAuthValue(rememberedAccount) as unknown as ReturnType<typeof useAuth>);
  });

  it('keeps phone entry out of returning-user sign-in and mPIN reset', async () => {
    const renderer = await renderLogin();

    expect(phoneFields(renderer)).toHaveLength(0);
    expect(renderer.root.findAllByType(TextInput).some((field) => field.props.accessibilityLabel === 'Six-digit mPIN')).toBe(true);
    expect(renderer.root.findAllByType(Text).some((text) => text.props.children === 'Different User?')).toBe(false);
    expect(renderer.root.findAllByType(Text).some((text) => text.props.children === 'DEMO PROTOTYPE')).toBe(false);

    tapTextButton(renderer, 'Reset mPIN?');
    expect(phoneFields(renderer)).toHaveLength(0);
    expect(renderer.root.findAllByType(TextInput).some((field) => field.props.accessibilityLabel === 'Six-digit mPIN')).toBe(false);
    expect(renderer.root.findAllByType(Text).some((text) => text.props.children === 'A verification code will be sent to the mobile number saved with your account.')).toBe(true);
  });

  it('shows no login phone field when no account is remembered and directs the user to registration', async () => {
    mockedUseAuth.mockReturnValue(makeAuthValue(null) as unknown as ReturnType<typeof useAuth>);
    const renderer = await renderLogin();

    expect(phoneFields(renderer)).toHaveLength(0);
    expect(renderer.root.findAllByType(TextInput).some((field) => field.props.accessibilityLabel === 'Six-digit mPIN')).toBe(false);
    expect(renderer.root.findAllByType(Text).some((text) => text.props.children === 'New here? Register with phone')).toBe(true);
  });

  it('keeps mobile-number entry in registration', async () => {
    const navigation = { navigate: jest.fn() };
    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(
        <RegisterScreen navigation={navigation as never} route={{ key: 'Register', name: 'Register' } as never} />,
      );
    });

    expect(phoneFields(renderer)).toHaveLength(1);
  });
});
