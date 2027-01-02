import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  addOfflineDemoWalletCredit, createMutationId, getOfflineDemoWalletCreditTotalPaise,
  getOfflineWalletReservationPaise, readCachedFareQuote, readCachedWalletBalance,
  readOfflineDemoWalletCredits, readOfflineMutations, writeCachedFareQuote, writeCachedWalletBalance, writeOfflineMutations,
  type OfflineMutation,
} from '../offlineQueue';
import type { FareQuote } from '../types';

describe('offline mutation queue', () => {
  beforeEach(async () => { await AsyncStorage.clear(); });

  it('generates a UUID v4 idempotency key', () => {
    expect(createMutationId()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  });

  it('persists mutations with account ownership and lifecycle state', async () => {
    const mutation: OfflineMutation = {
      id: createMutationId(),
      userId: 'account-a',
      operation: 'PROFILE_PATCH',
      payload: { name: 'Offline User' },
      createdAt: new Date().toISOString(),
      state: 'PENDING',
      attempts: 0,
    };
    await writeOfflineMutations([mutation]);
    await expect(readOfflineMutations()).resolves.toEqual([mutation]);
  });

  it('scopes cached wallet balances and fare quotes by account and route', async () => {
    await writeCachedWalletBalance('account-a', 1250);
    await writeCachedWalletBalance('account-b', 0);
    await expect(readCachedWalletBalance('account-a')).resolves.toMatchObject({ balancePaise: 1250 });
    await expect(readCachedWalletBalance('account-b')).resolves.toMatchObject({ balancePaise: 0 });

    const quote: FareQuote = {
      fareTableVersion: 'test-v1', disclaimer: 'Demo only', classCode: 'II',
      perAdultPaise: 500, perChildPaise: 250, adults: 1, children: 0, totalPaise: 500,
      lines: [{ label: 'Adult', quantity: 1, unitPaise: 500, amountPaise: 500 }],
    };
    await writeCachedFareQuote({ type: 'UNRESERVED', from: 'abc', to: 'def', trainType: 'ORDINARY' }, quote);
    await expect(readCachedFareQuote({ type: 'UNRESERVED', from: ' ABC ', to: 'DEF', trainType: 'ORDINARY' })).resolves.toEqual(quote);
    await expect(readCachedFareQuote({ type: 'UNRESERVED', from: 'DEF', to: 'ABC', trainType: 'ORDINARY' })).resolves.toBeNull();
  });

  it('stores offline demo credits separately and scopes them by account', async () => {
    const credit = await addOfflineDemoWalletCredit('account-a', 50_000, 0);
    const accountACredits = await readOfflineDemoWalletCredits('account-a');
    expect(accountACredits).toEqual([credit]);
    expect(getOfflineDemoWalletCreditTotalPaise(accountACredits)).toBe(50_000);
    await expect(readOfflineDemoWalletCredits('account-b')).resolves.toEqual([]);
    await expect(addOfflineDemoWalletCredit('account-a', 1_000_000, 1_500_000)).rejects.toThrow('cannot exceed ₹20,000');
  });

  it('reserves only the current account’s pending booking estimates', () => {
    const queued: OfflineMutation[] = [
      { id: 'one', userId: 'account-a', operation: 'BOOKING_UNRESERVED', payload: {}, createdAt: '', state: 'PENDING', attempts: 0, localEstimatedTotalPaise: 300 },
      { id: 'two', userId: 'account-a', operation: 'BOOKING_PLATFORM', payload: {}, createdAt: '', state: 'SYNCING', attempts: 0, localEstimatedTotalPaise: 200 },
      { id: 'three', userId: 'account-a', operation: 'BOOKING_PLATFORM', payload: {}, createdAt: '', state: 'SYNCED', attempts: 0, localEstimatedTotalPaise: 400 },
      { id: 'four', userId: 'account-b', operation: 'BOOKING_PLATFORM', payload: {}, createdAt: '', state: 'PENDING', attempts: 0, localEstimatedTotalPaise: 100 },
    ];
    expect(getOfflineWalletReservationPaise(queued, 'account-a', 1_000)).toBe(500);
    expect(getOfflineWalletReservationPaise(queued, 'account-b', 1_000)).toBe(100);
    expect(getOfflineWalletReservationPaise(queued, 'account-a', 400)).toBe(400);

    queued.push({ id: 'unknown', userId: 'account-a', operation: 'BOOKING_UNRESERVED', payload: {}, createdAt: '', state: 'PENDING', attempts: 0 });
    expect(getOfflineWalletReservationPaise(queued, 'account-a', 1_000)).toBe(1_000);
  });

  it('ignores malformed or unsupported stored operations instead of syncing them', async () => {
    await AsyncStorage.setItem('railwayone.offlineMutations.v1', JSON.stringify([
      { id: createMutationId(), userId: 'account-a', operation: 'UNKNOWN', payload: {}, createdAt: new Date().toISOString(), state: 'PENDING', attempts: 0 },
      { id: createMutationId(), userId: 'account-a', operation: 'PROFILE_PATCH', payload: [], createdAt: new Date().toISOString(), state: 'PENDING', attempts: 0 },
    ]));
    await expect(readOfflineMutations()).resolves.toEqual([]);
  });
});
