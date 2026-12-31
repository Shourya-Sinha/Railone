import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import CookieManager from '@preeternal/react-native-cookie-manager';
import { api } from '../api';
import { AuthProvider, useAuth } from '../AuthContext';

jest.mock('../api', () => ({
  api: jest.fn(async () => ({ ok: true })),
  ApiError: class ApiError extends Error { status = 401; },
  messageOf: (error: unknown) => error instanceof Error ? error.message : String(error),
}));
jest.mock('../config', () => ({
  getApiBaseUrl: () => 'https://demo.example/api',
  initializeApiConfig: jest.fn(async () => undefined),
}));

const CACHED_USER_KEY = 'railone.cachedUser.v1';
const REMEMBERED_ACCOUNT_KEY = 'railone.rememberedAccount.v1';
let currentAuth: ReturnType<typeof useAuth> | undefined;

function CaptureAuth() {
  currentAuth = useAuth();
  return null;
}

describe('native phone-session startup', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
    currentAuth = undefined;
  });

  it('treats a remembered phone as display-only and clears a persistent session before mPIN entry', async () => {
    await AsyncStorage.setItem(REMEMBERED_ACCOUNT_KEY, JSON.stringify({ phone: '9876543210', name: 'Aarav Sharma' }));
    await AsyncStorage.setItem(CACHED_USER_KEY, JSON.stringify({ id: 'cached-user', phone: '9876543210', name: 'Aarav Sharma', mpinEnabled: true }));

    await ReactTestRenderer.act(async () => {
      ReactTestRenderer.create(<AuthProvider><CaptureAuth /></AuthProvider>);
    });

    expect(currentAuth?.rememberedAccount).toEqual({ phone: '9876543210', name: 'Aarav Sharma' });
    expect(currentAuth?.user).toBeNull();
    expect(currentAuth?.loading).toBe(false);
    expect(api).toHaveBeenCalledWith('/auth/logout', { method: 'POST' });
    expect(api).not.toHaveBeenCalledWith('/auth/me');
    expect(CookieManager.clearByName).toHaveBeenCalledWith('https://demo.example/api', 'rw1_session');
    expect(AsyncStorage.removeItem).toHaveBeenCalledWith(CACHED_USER_KEY);
  });
});
