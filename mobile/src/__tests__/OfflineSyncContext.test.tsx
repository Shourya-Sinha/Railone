import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { api } from '../api';
import { useAuth } from '../AuthContext';
import { OfflineSyncProvider, useOfflineSync } from '../OfflineSyncContext';
import {
  addOfflineDemoWalletCredit, MAX_PENDING_OFFLINE_BOOKINGS, readOfflineMutations,
  writeCachedWalletBalance, writeOfflineMutations, type OfflineMutation,
} from '../offlineQueue';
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

  it('accepts more than 100 affordable offline booking drafts without any server sync', async () => {
    const fundedUser = { ...user, walletBalancePaise: 20_000 };
    mockedUseAuth.mockReturnValue({
      user: fundedUser,
      onlineAuthenticated: false,
      offlineUnlocked: true,
      reauthenticateOffline: jest.fn(async () => true),
      refresh: jest.fn(async () => undefined),
    } as unknown as ReturnType<typeof useAuth>);
    await writeCachedWalletBalance(user.id, 20_000);

    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(<OfflineSyncProvider><CaptureSync /></OfflineSyncProvider>);
    });

    await ReactTestRenderer.act(async () => {
      expect(MAX_PENDING_OFFLINE_BOOKINGS).toBeGreaterThanOrEqual(100);
      for (let index = 0; index < 100; index += 1) {
        await currentSync!.submit('BOOKING_UNRESERVED', {
          from: 'BKG', to: 'PNBE', journeyDate: '2026-12-17', trainType: 'EXPRESS', adults: 1, children: 0,
        }, { estimatedTotalPaise: 100 });
      }
    });

    await ReactTestRenderer.act(async () => {
      await currentSync!.submit('BOOKING_PLATFORM', { station: 'BKG', persons: 1 }, { estimatedTotalPaise: 100 });
    });
    const saved = await readOfflineMutations();
    expect(saved).toHaveLength(101);
    expect(saved.filter((item) => item.state === 'PENDING')).toHaveLength(101);
    expect(saved.every((item) => item.localEstimatedTotalPaise === 100)).toBe(true);
    expect(api).not.toHaveBeenCalled();
  });

  it('subtracts pending draft estimates from the cached wallet before accepting another booking', async () => {
    const fundedUser = { ...user, walletBalancePaise: 250 };
    mockedUseAuth.mockReturnValue({
      user: fundedUser,
      onlineAuthenticated: false,
      offlineUnlocked: true,
      reauthenticateOffline: jest.fn(async () => true),
      refresh: jest.fn(async () => undefined),
    } as unknown as ReturnType<typeof useAuth>);
    await writeCachedWalletBalance(user.id, 250);

    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(<OfflineSyncProvider><CaptureSync /></OfflineSyncProvider>);
    });

    await ReactTestRenderer.act(async () => {
      await currentSync!.submit('BOOKING_UNRESERVED', { from: 'BKG', to: 'PNBE' }, { estimatedTotalPaise: 150 });
    });
    let insufficientError: unknown;
    await ReactTestRenderer.act(async () => {
      try {
        await currentSync!.submit('BOOKING_PLATFORM', { station: 'BKG' }, { estimatedTotalPaise: 101 });
      } catch (error) { insufficientError = error; }
    });
    expect(insufficientError).toMatchObject({ code: 'OFFLINE_INSUFFICIENT_BALANCE' });
    expect(await readOfflineMutations()).toHaveLength(1);

    await ReactTestRenderer.act(async () => {
      await currentSync!.submit('BOOKING_PLATFORM', { station: 'BKG' }, { estimatedTotalPaise: 100 });
    });
    let emptyError: unknown;
    await ReactTestRenderer.act(async () => {
      try {
        await currentSync!.submit('BOOKING_PLATFORM', { station: 'BKG' }, { estimatedTotalPaise: 1 });
      } catch (error) { emptyError = error; }
    });
    expect(emptyError).toMatchObject({ code: 'OFFLINE_WALLET_EMPTY' });
    expect(await readOfflineMutations()).toHaveLength(2);
    expect(api).not.toHaveBeenCalled();
  });

  it('counts local offline demo credits toward draft affordability without syncing them', async () => {
    await writeCachedWalletBalance(user.id, 0);
    await addOfflineDemoWalletCredit(user.id, 10_000, 0);

    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(<OfflineSyncProvider><CaptureSync /></OfflineSyncProvider>);
    });
    await ReactTestRenderer.act(async () => {
      await currentSync!.submit('BOOKING_PLATFORM', { station: 'BKG', persons: 1 }, { estimatedTotalPaise: 10_000 });
    });

    const queued = await readOfflineMutations();
    expect(queued).toHaveLength(1);
    expect(queued[0]).toMatchObject({ operation: 'BOOKING_PLATFORM', localEstimatedTotalPaise: 10_000, state: 'PENDING' });
    expect(api).not.toHaveBeenCalled();
  });

  it('requires a saved fare and a non-empty cached wallet for offline drafts', async () => {
    const fundedUser = { ...user, walletBalancePaise: 500 };
    mockedUseAuth.mockReturnValue({
      user: fundedUser,
      onlineAuthenticated: false,
      offlineUnlocked: true,
      reauthenticateOffline: jest.fn(async () => true),
      refresh: jest.fn(async () => undefined),
    } as unknown as ReturnType<typeof useAuth>);
    await writeCachedWalletBalance(user.id, 500);

    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(<OfflineSyncProvider><CaptureSync /></OfflineSyncProvider>);
    });

    let fareError: unknown;
    await ReactTestRenderer.act(async () => {
      try { await currentSync!.submit('BOOKING_UNRESERVED', { from: 'BKG', to: 'PNBE' }); }
      catch (error) { fareError = error; }
    });
    expect(fareError).toMatchObject({ code: 'OFFLINE_FARE_UNAVAILABLE' });
    expect(await readOfflineMutations()).toHaveLength(0);

    await writeCachedWalletBalance(user.id, 0);
    let walletError: unknown;
    await ReactTestRenderer.act(async () => {
      try { await currentSync!.submit('BOOKING_UNRESERVED', { from: 'BKG', to: 'PNBE' }, { estimatedTotalPaise: 50 }); }
      catch (error) { walletError = error; }
    });
    expect(walletError).toMatchObject({ code: 'OFFLINE_WALLET_EMPTY' });
    expect(await readOfflineMutations()).toHaveLength(0);
  });
});
