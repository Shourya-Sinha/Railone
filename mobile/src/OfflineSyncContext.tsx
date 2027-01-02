import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import { ApiError, api, isTemporaryApiFailure } from './api';
import { useAuth } from './AuthContext';
import {
  countPendingOfflineBookings, createMutationId, getOfflineDemoWalletCreditTotalPaise,
  getOfflineWalletReservationPaise, MAX_PENDING_OFFLINE_BOOKINGS, readCachedWalletBalance,
  readOfflineDemoWalletCredits, readOfflineMutations, writeOfflineMutations,
  type OfflineMutation, type OfflineOperation,
} from './offlineQueue';

export type SyncSubmission<T = unknown> =
  | { state: 'SYNCED'; data: T; mutation: OfflineMutation }
  | { state: 'PENDING'; mutation: OfflineMutation };

export interface OfflineSubmitOptions {
  estimatedTotalPaise?: number;
}

interface OfflineSyncValue {
  online: boolean;
  onlineAuthenticated: boolean;
  syncing: boolean;
  revision: number;
  mutations: OfflineMutation[];
  submit: <T = unknown>(operation: OfflineOperation, payload: Record<string, unknown>, options?: OfflineSubmitOptions) => Promise<SyncSubmission<T>>;
  syncNow: () => Promise<void>;
  dismiss: (id: string) => Promise<void>;
}

const Context = createContext<OfflineSyncValue | null>(null);
const temporary = (error: unknown) => isTemporaryApiFailure(error) || (error instanceof ApiError && error.status === 401);

function reachable(state: NetInfoState) {
  return state.isConnected !== false && state.isInternetReachable !== false;
}

async function sendMutation(mutation: OfflineMutation): Promise<unknown> {
  const options = { idempotencyKey: mutation.id };
  switch (mutation.operation) {
    case 'BOOKING_UNRESERVED':
      return api('/bookings/unreserved', { ...options, method: 'POST', body: mutation.payload });
    case 'BOOKING_PLATFORM':
      return api('/bookings/platform', { ...options, method: 'POST', body: mutation.payload });
    case 'PROFILE_PATCH':
      return api('/me', { ...options, method: 'PATCH', body: mutation.payload });
    case 'BOOKING_CANCEL':
      return api(`/bookings/${encodeURIComponent(String(mutation.payload.bookingId))}/cancel`, { ...options, method: 'POST' });
    default: {
      const unsupported: never = mutation.operation;
      throw new ApiError(400, 'SYNC_UNSUPPORTED', `Unsupported offline operation: ${String(unsupported)}`);
    }
  }
}

export function OfflineSyncProvider({ children }: React.PropsWithChildren) {
  const { user, onlineAuthenticated, offlineUnlocked, reauthenticateOffline, refresh } = useAuth();
  const [online, setOnline] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [revision, setRevision] = useState(0);
  const [mutations, setMutations] = useState<OfflineMutation[]>([]);
  const mutationsRef = useRef<OfflineMutation[]>([]);
  const loaded = useRef(false);
  const loadPromise = useRef<Promise<void> | null>(null);
  const syncPromise = useRef<Promise<void> | null>(null);
  const writes = useRef<Promise<void>>(Promise.resolve());
  const submitQueue = useRef<Promise<void>>(Promise.resolve());

  const commit = useCallback((next: OfflineMutation[]) => {
    mutationsRef.current = next;
    setMutations(next);
    const write = writes.current.catch(() => undefined).then(() => writeOfflineMutations(next));
    writes.current = write;
    return write;
  }, []);

  const ensureLoaded = useCallback(() => {
    if (!loadPromise.current) {
      loadPromise.current = readOfflineMutations().then(async (stored) => {
        const normalized = stored.map((item) => item.state === 'SYNCING' ? { ...item, state: 'PENDING' as const } : item);
        mutationsRef.current = normalized;
        setMutations(normalized);
        loaded.current = true;
        if (normalized.some((item, index) => item !== stored[index])) await commit(normalized);
      });
    }
    return loadPromise.current;
  }, [commit]);

  useEffect(() => { void ensureLoaded(); }, [ensureLoaded]);
  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => setOnline(reachable(state)));
    void NetInfo.fetch().then((state) => setOnline(reachable(state))).catch(() => setOnline(false));
    return unsubscribe;
  }, []);

  const updateMutation = useCallback(async (id: string, update: Partial<OfflineMutation>) => {
    const current = mutationsRef.current;
    const next = current.map((item) => item.id === id ? { ...item, ...update } : item);
    await commit(next);
  }, [commit]);

  const syncNow = useCallback((): Promise<void> => {
    if (syncPromise.current) return syncPromise.current;
    if (!loaded.current || !online || !user || (!onlineAuthenticated && !offlineUnlocked)) return Promise.resolve();

    setSyncing(true);
    const task = (async () => {
      if (!onlineAuthenticated && !(await reauthenticateOffline())) return;
      const attempted = new Set<string>();
      while (true) {
        const next = [...mutationsRef.current]
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
          .find((item) => item.userId === user.id && item.state === 'PENDING' && !attempted.has(item.id));
        if (!next) break;
        attempted.add(next.id);
        await updateMutation(next.id, { state: 'SYNCING', attempts: next.attempts + 1, lastError: undefined, errorCode: undefined, errorStatus: undefined });
        try {
          const response = await sendMutation(next);
          const serverBookingId = (response as { booking?: { id?: string } } | null)?.booking?.id;
          await updateMutation(next.id, { state: 'SYNCED', response, serverBookingId, lastError: undefined, errorCode: undefined, errorStatus: undefined });
          setRevision((value) => value + 1);
          if (next.operation === 'PROFILE_PATCH' || next.operation === 'BOOKING_CANCEL') await refresh();
        } catch (error) {
          const isRetryable = temporary(error);
          await updateMutation(next.id, {
            state: isRetryable ? 'PENDING' : 'REJECTED',
            lastError: error instanceof Error ? error.message : 'The server rejected this change.',
            errorCode: error instanceof ApiError ? error.code : undefined,
            errorStatus: error instanceof ApiError ? error.status : undefined,
          });
          if (error instanceof ApiError && error.status === 401) await refresh();
          if (isRetryable) break;
        }
      }
    })();
    syncPromise.current = task;
    void task.finally(() => {
      if (syncPromise.current === task) syncPromise.current = null;
      setSyncing(false);
    });
    return task;
  }, [online, onlineAuthenticated, offlineUnlocked, reauthenticateOffline, user, updateMutation, refresh]);

  useEffect(() => {
    if (loaded.current && online && user && (onlineAuthenticated || offlineUnlocked)) void syncNow();
  }, [loaded, online, onlineAuthenticated, offlineUnlocked, user?.id, mutations, syncNow, user]);

  useEffect(() => {
    if (!loaded.current || !online || onlineAuthenticated || !offlineUnlocked || !user) return undefined;
    // NetInfo can stay "online" while the API host is recovering. Retry server
    // authentication periodically so queued changes do not depend on a new network event.
    const retry = setInterval(() => { void syncNow(); }, 15_000);
    return () => clearInterval(retry);
  }, [online, onlineAuthenticated, offlineUnlocked, user?.id, syncNow, user]);

  const submit = useCallback(<T,>(operation: OfflineOperation, payload: Record<string, unknown>, options: OfflineSubmitOptions = {}): Promise<SyncSubmission<T>> => {
    const task = submitQueue.current.catch(() => undefined).then(async (): Promise<SyncSubmission<T>> => {
      if (!user) throw new ApiError(401, 'UNAUTHENTICATED', 'Sign in again before saving this change.');
      await ensureLoaded();
      const isBooking = operation === 'BOOKING_UNRESERVED' || operation === 'BOOKING_PLATFORM';
      const estimate = options.estimatedTotalPaise;
      if (estimate !== undefined && (!Number.isSafeInteger(estimate) || estimate <= 0)) {
        throw new ApiError(400, 'INVALID_LOCAL_ESTIMATE', 'The saved fare estimate is invalid.');
      }

      if (isBooking) {
        let pendingBookings = countPendingOfflineBookings(mutationsRef.current, user.id);
        if (pendingBookings >= MAX_PENDING_OFFLINE_BOOKINGS && online) {
          await syncNow();
          pendingBookings = countPendingOfflineBookings(mutationsRef.current, user.id);
        }
        if (pendingBookings >= MAX_PENDING_OFFLINE_BOOKINGS) {
          throw new ApiError(429, 'OFFLINE_BOOKING_LIMIT', `You can keep up to ${MAX_PENDING_OFFLINE_BOOKINGS} booking drafts pending on this device.`);
        }
      }

      // A local-only booking must have both a cached amount and enough unreserved
      // wallet balance. Existing PENDING/SYNCING drafts reserve their estimates.
      if (isBooking && (!online || !onlineAuthenticated)) {
        if (estimate === undefined) {
          throw new ApiError(409, 'OFFLINE_FARE_UNAVAILABLE', 'Connect once and save a fare estimate before booking this route offline.');
        }
        const [cachedWallet, localCredits] = await Promise.all([
          readCachedWalletBalance(user.id).catch(() => null),
          readOfflineDemoWalletCredits(user.id).catch(() => []),
        ]);
        const serverBalancePaise = cachedWallet?.balancePaise ?? user.walletBalancePaise;
        const balancePaise = serverBalancePaise + getOfflineDemoWalletCreditTotalPaise(localCredits);
        if (!Number.isSafeInteger(balancePaise) || balancePaise <= 0) {
          throw new ApiError(402, 'OFFLINE_WALLET_EMPTY', 'Offline booking is unavailable because the last saved wallet balance is empty.');
        }
        const reservedPaise = getOfflineWalletReservationPaise(mutationsRef.current, user.id, balancePaise);
        const availablePaise = Math.max(0, balancePaise - reservedPaise);
        if (availablePaise <= 0) {
          throw new ApiError(402, 'OFFLINE_WALLET_EMPTY', 'Your saved wallet balance is fully reserved for pending offline booking drafts.');
        }
        if (estimate > availablePaise) {
          throw new ApiError(402, 'OFFLINE_INSUFFICIENT_BALANCE', 'The saved wallet balance after pending draft reservations does not cover this estimated fare.');
        }
      }

      const mutation: OfflineMutation = {
        id: createMutationId(),
        userId: user.id,
        operation,
        payload,
        createdAt: new Date().toISOString(),
        state: 'PENDING',
        attempts: 0,
        ...(isBooking && estimate !== undefined ? { localEstimatedTotalPaise: estimate } : {}),
      };
      await commit([...mutationsRef.current, mutation]);
      if (online) await syncNow();

      const saved = mutationsRef.current.find((item) => item.id === mutation.id) ?? mutation;
      if (saved.state === 'REJECTED') {
        throw new ApiError(saved.errorStatus ?? 400, saved.errorCode ?? 'SYNC_REJECTED', saved.lastError ?? 'The server rejected this change.');
      }
      if (saved.state === 'SYNCED') return { state: 'SYNCED', data: saved.response as T, mutation: saved };
      return { state: 'PENDING', mutation: saved };
    });
    submitQueue.current = task.then(() => undefined, () => undefined);
    return task;
  }, [user, ensureLoaded, commit, online, onlineAuthenticated, syncNow]);

  const dismiss = useCallback(async (id: string) => {
    await ensureLoaded();
    const next = mutationsRef.current.filter((item) => item.id !== id || item.state === 'PENDING' || item.state === 'SYNCING');
    await commit(next);
  }, [ensureLoaded, commit]);

  const value = useMemo(() => ({ online, onlineAuthenticated, syncing, revision, mutations, submit, syncNow, dismiss }), [online, onlineAuthenticated, syncing, revision, mutations, submit, syncNow, dismiss]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useOfflineSync() {
  const value = useContext(Context);
  if (!value) throw new Error('useOfflineSync must be inside OfflineSyncProvider');
  return value;
}
