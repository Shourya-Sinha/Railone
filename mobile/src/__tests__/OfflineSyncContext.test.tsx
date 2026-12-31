import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { api } from '../api';
import { useAuth } from '../AuthContext';
import { OfflineSyncProvider, useOfflineSync } from '../OfflineSyncContext';
import { writeOfflineMutations, type OfflineMutation } from '../offlineQueue';
import type { User } from '../types';

jest.mock('../AuthContext', () => ({ useAuth: jest.fn() }));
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
  };
});

const netInfoMock = NetInfo as unknown as { addEventListener: jest.Mock; fetch: jest.Mock };
const mockedUseAuth = jest.mocked(useAuth);
const mockedApi = jest.mocked(api);
const user = {
  id: 'user-1', email: null, phone: '9876543210', name: 'Aarav Sharma',
  mpinEnabled: true, passwordEnabled: false, role: 'USER', walletBalancePaise: 0,
  preferences: {}, createdAt: '2025-01-01T00:00:00.000Z',
} as User;
const offlineState = { type: 'none', isConnected: false, isInternetReachable: false, details: null };
const onlineState = { type: 'wifi', isConnected: true, isInternetReachable: true, details: null };
let currentSync: ReturnType<typeof useOfflineSync> | undefined;
let networkListener: ((state: typeof onlineState) => void) | undefined;
let renderer: ReactTestRenderer.ReactTestRenderer | undefined;

function CaptureSync() {
  currentSync = useOfflineSync();
  return null;
}

describe('offline sync after local mPIN unlock', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    jest.clearAllMocks();
    currentSync = undefined;
    renderer = undefined;
    networkListener = undefined;
    netInfoMock.fetch.mockResolvedValue(offlineState);
    netInfoMock.addEventListener.mockImplementation((listener: (state: typeof onlineState) => void) => {
      networkListener = listener;
      return jest.fn();
    });
    mockedUseAuth.mockReturnValue({
      user,
      onlineAuthenticated: false,
      offlineUnlocked: true,
      reauthenticateOffline: jest.fn(async () => true),
      refresh: jest.fn(async () => undefined),
    } as unknown as ReturnType<typeof useAuth>);
  });

  afterEach(() => {
    if (renderer) ReactTestRenderer.act(() => renderer?.unmount());
  });

  it('waits offline, then reauthenticates and syncs the queued mutation when connectivity returns', async () => {
    const mutation: OfflineMutation = {
      id: 'mutation-1',
      userId: user.id,
      operation: 'PROFILE_PATCH',
      payload: { name: 'Aarav Offline' },
      createdAt: '2026-12-17T12:00:00.000Z',
      state: 'PENDING',
      attempts: 0,
    };
    await writeOfflineMutations([mutation]);

    let syncFinished!: () => void;
    const completed = new Promise<void>((resolve) => { syncFinished = resolve; });
    let authState: ReturnType<typeof useAuth>;
    const reauthenticateOffline = jest.fn(async () => {
      authState = { ...authState, onlineAuthenticated: true, offlineUnlocked: false };
      return true;
    });
    const refresh = jest.fn(async () => { syncFinished(); });
    authState = {
      user,
      onlineAuthenticated: false,
      offlineUnlocked: true,
      reauthenticateOffline,
      refresh,
    } as unknown as ReturnType<typeof useAuth>;
    mockedUseAuth.mockImplementation(() => authState);
    mockedApi.mockResolvedValue({ updated: true } as never);

    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(<OfflineSyncProvider><CaptureSync /></OfflineSyncProvider>);
    });

    expect(currentSync?.online).toBe(false);
    expect(api).not.toHaveBeenCalled();
    expect(reauthenticateOffline).not.toHaveBeenCalled();

    await ReactTestRenderer.act(async () => {
      networkListener?.(onlineState);
    });
    await ReactTestRenderer.act(async () => {
      await completed;
    });

    expect(reauthenticateOffline).toHaveBeenCalledTimes(1);
    expect(api).toHaveBeenCalledWith('/me', {
      method: 'PATCH',
      body: mutation.payload,
      idempotencyKey: mutation.id,
    });
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(currentSync?.mutations.find((item) => item.id === mutation.id)?.state).toBe('SYNCED');
  });
});
