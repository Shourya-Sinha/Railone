import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import CookieManager from '@preeternal/react-native-cookie-manager';
import Keychain from 'react-native-keychain';
import { api, ApiError } from '../api';
import { AuthProvider, useAuth } from '../AuthContext';
import { clearOfflineMpin, saveOfflineMpin } from '../offlineAuth';

jest.mock('../api', () => {
  class MockApiError extends Error {
    status: number;
    code: string;
    constructor(...args: [number, string, string]) {
      super(args[2]);
      this.status = args[0];
      this.code = args[1];
    }
  }
  return {
    api: jest.fn(async () => ({})),
    ApiError: MockApiError,
    isTemporaryApiFailure: (error: unknown) => error instanceof MockApiError &&
      (error.status === 0 || error.status === 408 || error.status === 425 || error.status === 429 || error.status >= 500),
    messageOf: (error: unknown) => error instanceof Error ? error.message : String(error),
  };
});
jest.mock('../config', () => ({
  getApiBaseUrl: () => 'https://demo.example/api',
  initializeApiConfig: jest.fn(async () => undefined),
}));

const CACHED_USER_KEY = 'railone.cachedUser.v1';
const REMEMBERED_ACCOUNT_KEY = 'railone.rememberedAccount.v1';
const phone = '9876543210';
const mpin = '246810';
const cachedUser = {
  id: 'cached-user',
  email: null,
  phone,
  name: 'Aarav Sharma',
  mpinEnabled: true,
  passwordEnabled: false,
  role: 'USER' as const,
  walletBalancePaise: 0,
  preferences: {},
  createdAt: '2025-01-01T00:00:00.000Z',
};
let currentAuth: ReturnType<typeof useAuth> | undefined;
let renderer: ReactTestRenderer.ReactTestRenderer | undefined;

function CaptureAuth() {
  currentAuth = useAuth();
  return null;
}

async function renderProvider() {
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(<AuthProvider><CaptureAuth /></AuthProvider>);
  });
}

async function seedRememberedAccount() {
  await AsyncStorage.setItem(REMEMBERED_ACCOUNT_KEY, JSON.stringify({ phone, name: cachedUser.name }));
  await AsyncStorage.setItem(CACHED_USER_KEY, JSON.stringify(cachedUser));
}

const mockedApi = jest.mocked(api);

describe('native phone-session startup and offline mPIN', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    await clearOfflineMpin();
    jest.clearAllMocks();
    currentAuth = undefined;
    renderer = undefined;
  });

  afterEach(() => {
    if (renderer) ReactTestRenderer.act(() => renderer?.unmount());
  });

  it('keeps a remembered account locked on startup while preserving its confirmed profile for offline use', async () => {
    await seedRememberedAccount();

    await renderProvider();

    expect(currentAuth?.rememberedAccount).toEqual({ phone, name: 'Aarav Sharma' });
    expect(currentAuth?.user).toBeNull();
    expect(currentAuth?.offlineUnlocked).toBe(false);
    expect(currentAuth?.loading).toBe(false);
    expect(api).not.toHaveBeenCalledWith('/auth/logout', { method: 'POST' });
    expect(api).not.toHaveBeenCalledWith('/auth/me');
    expect(CookieManager.clearByName).toHaveBeenCalledWith('https://demo.example/api', 'rw1_session');
    await expect(AsyncStorage.getItem(CACHED_USER_KEY)).resolves.toBe(JSON.stringify(cachedUser));
  });

  it('opens a local-only session when the server is unavailable and the saved mPIN matches', async () => {
    await seedRememberedAccount();
    await saveOfflineMpin(phone, mpin);
    await renderProvider();
    mockedApi.mockRejectedValueOnce(new ApiError(0, 'NETWORK', 'Could not reach the API.'));

    await ReactTestRenderer.act(async () => {
      await expect(currentAuth?.loginMpin(phone, mpin)).resolves.toBeUndefined();
    });

    expect(currentAuth?.user).toEqual(cachedUser);
    expect(currentAuth?.offlineUnlocked).toBe(true);
    expect(currentAuth?.onlineAuthenticated).toBe(false);
    expect(api).toHaveBeenCalledWith('/auth/login-mpin', { body: { phone, mpin } });
    expect(api).not.toHaveBeenCalledWith('/auth/me');
  });

  it('does not unlock locally for an incorrect mPIN', async () => {
    await seedRememberedAccount();
    await saveOfflineMpin(phone, mpin);
    await renderProvider();
    mockedApi.mockRejectedValueOnce(new ApiError(0, 'NETWORK', 'Could not reach the API.'));

    await ReactTestRenderer.act(async () => {
      await expect(currentAuth?.loginMpin(phone, '000000')).rejects.toMatchObject({ code: 'OFFLINE_MPIN_UNVERIFIED' });
    });

    expect(currentAuth?.user).toBeNull();
    expect(currentAuth?.offlineUnlocked).toBe(false);
    expect(currentAuth?.onlineAuthenticated).toBe(false);
  });

  it('does not fall back to local unlock when the reachable server rejects the mPIN', async () => {
    await seedRememberedAccount();
    await saveOfflineMpin(phone, mpin);
    await renderProvider();
    mockedApi.mockRejectedValueOnce(new ApiError(401, 'INVALID_MPIN', 'Incorrect mPIN.'));

    await ReactTestRenderer.act(async () => {
      await expect(currentAuth?.loginMpin(phone, mpin)).rejects.toMatchObject({ status: 401, code: 'INVALID_MPIN' });
    });

    expect(currentAuth?.user).toBeNull();
    expect(currentAuth?.offlineUnlocked).toBe(false);
    expect(Keychain.getGenericPassword).toHaveBeenCalledWith({ service: 'com.railone.auth.offline-mpin.v1' });
    expect(Keychain.resetGenericPassword).toHaveBeenCalledWith({ service: 'com.railone.auth.offline-mpin.v1' });
  });

  it('provisions the device-only verifier only after an online mPIN login and /auth/me confirmation', async () => {
    await seedRememberedAccount();
    await renderProvider();
    mockedApi.mockImplementation(async (path) => {
      if (path === '/auth/me') return { user: cachedUser, unreadNotifications: 1 } as never;
      return { user: cachedUser } as never;
    });

    await ReactTestRenderer.act(async () => {
      await currentAuth?.loginMpin(phone, mpin);
    });

    expect(Keychain.setGenericPassword).toHaveBeenCalledWith(phone, mpin, expect.objectContaining({
      service: 'com.railone.auth.offline-mpin.v1',
      accessible: 'AccessibleWhenUnlockedThisDeviceOnly',
    }));
    expect(currentAuth?.onlineAuthenticated).toBe(true);
    expect(currentAuth?.offlineUnlocked).toBe(false);
    expect(currentAuth?.user).toEqual(cachedUser);
  });

  it('provisions offline unlock from a successful phone registration', async () => {
    mockedApi.mockImplementation(async (path) => {
      if (path === '/auth/me') return { user: cachedUser, unreadNotifications: 0 } as never;
      return { user: cachedUser } as never;
    });
    await renderProvider();

    await ReactTestRenderer.act(async () => {
      await currentAuth?.registerPhone({ name: cachedUser.name, phone, otp: '123456', mpin });
    });

    expect(api).toHaveBeenCalledWith('/auth/register-phone', {
      body: { name: cachedUser.name, phone, otp: '123456', mpin },
    });
    expect(Keychain.setGenericPassword).toHaveBeenCalledWith(phone, mpin, expect.objectContaining({
      service: 'com.railone.auth.offline-mpin.v1',
    }));
    expect(currentAuth?.onlineAuthenticated).toBe(true);
    expect(currentAuth?.offlineUnlocked).toBe(false);
  });

  it('reauthenticates the local-only account when the server is reachable again', async () => {
    await seedRememberedAccount();
    await saveOfflineMpin(phone, mpin);
    await renderProvider();
    mockedApi.mockRejectedValueOnce(new ApiError(0, 'NETWORK', 'Could not reach the API.'));
    await ReactTestRenderer.act(async () => {
      await currentAuth?.loginMpin(phone, mpin);
    });

    mockedApi.mockImplementation(async (path) => {
      if (path === '/auth/me') return { user: cachedUser, unreadNotifications: 2 } as never;
      return { user: cachedUser } as never;
    });
    await ReactTestRenderer.act(async () => {
      await expect(currentAuth?.reauthenticateOffline()).resolves.toBe(true);
    });

    expect(api).toHaveBeenCalledWith('/auth/login-mpin', { body: { phone, mpin } });
    expect(api).toHaveBeenCalledWith('/auth/me');
    expect(currentAuth?.onlineAuthenticated).toBe(true);
    expect(currentAuth?.offlineUnlocked).toBe(false);
  });
});
