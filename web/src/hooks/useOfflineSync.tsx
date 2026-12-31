import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ApiError, api, isTemporaryApiFailure } from '@/lib/api';
import {
  createMutationId, readOfflineMutations, removeOfflineMutation, writeOfflineMutation,
  type OfflineMutation, type OfflineOperation,
} from '@/lib/offlineQueue';
import { useAuth } from './useAuth';

export type SyncSubmission<T = unknown> =
  | { state: 'SYNCED'; data: T; mutation: OfflineMutation }
  | { state: 'PENDING'; mutation: OfflineMutation };

interface OfflineSyncValue {
  online: boolean;
  onlineAuthenticated: boolean;
  syncing: boolean;
  mutations: OfflineMutation[];
  submit: <T = unknown>(operation: OfflineOperation, payload: Record<string, unknown>) => Promise<SyncSubmission<T>>;
  syncNow: () => Promise<void>;
  dismiss: (id: string) => Promise<void>;
}

const Context = createContext<OfflineSyncValue | null>(null);
const isRetryable = (error: unknown) => isTemporaryApiFailure(error) || (error instanceof ApiError && error.status === 401);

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

export function OfflineSyncProvider({ children }: { children: ReactNode }) {
  const { user, onlineAuthenticated, refresh } = useAuth();
  const queryClient = useQueryClient();
  const [online, setOnline] = useState(() => typeof navigator === 'undefined' || navigator.onLine);
  const [syncing, setSyncing] = useState(false);
  const [mutations, setMutations] = useState<OfflineMutation[]>([]);
  const mutationsRef = useRef<OfflineMutation[]>([]);
  const loaded = useRef(false);
  const loadPromise = useRef<Promise<void> | null>(null);
  const syncPromise = useRef<Promise<void> | null>(null);
  const writes = useRef<Promise<void>>(Promise.resolve());

  const commit = useCallback((next: OfflineMutation[]) => {
    mutationsRef.current = next;
    setMutations(next);
    const write = writes.current.catch(() => undefined).then(async () => {
      await Promise.all(next.map((item) => writeOfflineMutation(item)));
      const existingIds = new Set(next.map((item) => item.id));
      const stored = await readOfflineMutations();
      await Promise.all(stored.filter((item) => !existingIds.has(item.id)).map((item) => removeOfflineMutation(item.id)));
    });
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

  useEffect(() => { void ensureLoaded().catch(() => { loaded.current = true; }); }, [ensureLoaded]);
  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const updateMutation = useCallback(async (id: string, update: Partial<OfflineMutation>) => {
    const current = mutationsRef.current;
    const next = current.map((item) => item.id === id ? { ...item, ...update } : item);
    await commit(next);
  }, [commit]);

  const syncNow = useCallback((): Promise<void> => {
    if (syncPromise.current) return syncPromise.current;
    if (!loaded.current || !online || !onlineAuthenticated || !user) return Promise.resolve();

    setSyncing(true);
    const task = (async () => {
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
          await queryClient.invalidateQueries();
          if (next.operation === 'PROFILE_PATCH' || next.operation === 'BOOKING_CANCEL') refresh();
        } catch (error) {
          const retryable = isRetryable(error);
          await updateMutation(next.id, {
            state: retryable ? 'PENDING' : 'REJECTED',
            lastError: error instanceof Error ? error.message : 'The server rejected this change.',
            errorCode: error instanceof ApiError ? error.code : undefined,
            errorStatus: error instanceof ApiError ? error.status : undefined,
          });
          if (error instanceof ApiError && error.status === 401) refresh();
          if (retryable) break;
        }
      }
    })();
    syncPromise.current = task;
    void task.finally(() => {
      if (syncPromise.current === task) syncPromise.current = null;
      setSyncing(false);
    }).catch(() => undefined);
    return task;
  }, [online, onlineAuthenticated, user, updateMutation, queryClient, refresh]);

  useEffect(() => {
    if (loaded.current && online && onlineAuthenticated && user) void syncNow().catch(() => undefined);
  }, [online, onlineAuthenticated, user?.id, mutations, syncNow, user]);

  const submit = useCallback(async <T,>(operation: OfflineOperation, payload: Record<string, unknown>): Promise<SyncSubmission<T>> => {
    if (!user) throw new ApiError(401, 'UNAUTHENTICATED', 'Sign in again before saving this change.');
    await ensureLoaded();
    const mutation: OfflineMutation = {
      id: createMutationId(),
      userId: user.id,
      operation,
      payload,
      createdAt: new Date().toISOString(),
      state: 'PENDING',
      attempts: 0,
    };
    await commit([...mutationsRef.current, mutation]);
    if (online) await syncNow();

    const saved = mutationsRef.current.find((item) => item.id === mutation.id) ?? mutation;
    if (saved.state === 'REJECTED') {
      throw new ApiError(saved.errorStatus ?? 400, saved.errorCode ?? 'SYNC_REJECTED', saved.lastError ?? 'The server rejected this change.');
    }
    if (saved.state === 'SYNCED') return { state: 'SYNCED', data: saved.response as T, mutation: saved };
    return { state: 'PENDING', mutation: saved };
  }, [user, ensureLoaded, commit, online, syncNow]);

  const dismiss = useCallback(async (id: string) => {
    await ensureLoaded();
    const next = mutationsRef.current.filter((item) => item.id !== id || item.state === 'PENDING' || item.state === 'SYNCING');
    await commit(next);
  }, [ensureLoaded, commit]);

  const value = useMemo(() => ({ online, onlineAuthenticated, syncing, mutations, submit, syncNow, dismiss }), [online, onlineAuthenticated, syncing, mutations, submit, syncNow, dismiss]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useOfflineSync() {
  const value = useContext(Context);
  if (!value) throw new Error('useOfflineSync must be inside OfflineSyncProvider');
  return value;
}
