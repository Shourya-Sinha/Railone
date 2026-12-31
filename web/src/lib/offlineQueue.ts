import type { User } from './types';

const DB_NAME = 'railwayone-offline-v1';
const DB_VERSION = 1;
const QUEUE_STORE = 'mutations';
const META_STORE = 'meta';

export type OfflineOperation = 'BOOKING_UNRESERVED' | 'BOOKING_PLATFORM' | 'PROFILE_PATCH' | 'BOOKING_CANCEL';
export type OfflineMutationState = 'PENDING' | 'SYNCING' | 'SYNCED' | 'REJECTED';

export interface OfflineMutation {
  id: string;
  userId: string;
  operation: OfflineOperation;
  payload: Record<string, unknown>;
  createdAt: string;
  state: OfflineMutationState;
  attempts: number;
  lastError?: string;
  errorCode?: string;
  errorStatus?: number;
  response?: unknown;
  serverBookingId?: string;
}

interface MetaRecord { key: string; value: unknown }

const VALID_OPERATIONS = new Set<OfflineOperation>(['BOOKING_UNRESERVED', 'BOOKING_PLATFORM', 'PROFILE_PATCH', 'BOOKING_CANCEL']);
const VALID_STATES = new Set<OfflineMutationState>(['PENDING', 'SYNCING', 'SYNCED', 'REJECTED']);

function isOfflineMutation(value: unknown): value is OfflineMutation {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<OfflineMutation>;
  return typeof item.id === 'string' && typeof item.userId === 'string' && item.userId.length > 0 &&
    VALID_OPERATIONS.has(item.operation as OfflineOperation) && VALID_STATES.has(item.state as OfflineMutationState) &&
    !!item.payload && typeof item.payload === 'object' && !Array.isArray(item.payload) &&
    typeof item.createdAt === 'string' && Number.isInteger(item.attempts) && (item.attempts ?? -1) >= 0;
}

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('This browser does not support offline storage.'));
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(QUEUE_STORE)) database.createObjectStore(QUEUE_STORE, { keyPath: 'id' });
      if (!database.objectStoreNames.contains(META_STORE)) database.createObjectStore(META_STORE, { keyPath: 'key' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open offline storage.'));
    request.onblocked = () => reject(new Error('Offline storage is blocked by another tab.'));
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('Offline storage transaction failed.'));
    transaction.onabort = () => reject(transaction.error ?? new Error('Offline storage transaction was cancelled.'));
  });
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Offline storage request failed.'));
  });
}

export function createMutationId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') crypto.getRandomValues(bytes);
  else for (let index = 0; index < bytes.length; index += 1) bytes[index] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (value) => value.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export async function readOfflineMutations(): Promise<OfflineMutation[]> {
  const database = await openDatabase();
  try {
    const transaction = database.transaction(QUEUE_STORE, 'readonly');
    const results = await requestResult(transaction.objectStore(QUEUE_STORE).getAll()) as unknown[];
    await transactionDone(transaction);
    return results.filter(isOfflineMutation);
  } finally { database.close(); }
}

export async function writeOfflineMutation(mutation: OfflineMutation): Promise<void> {
  const database = await openDatabase();
  try {
    const transaction = database.transaction(QUEUE_STORE, 'readwrite');
    transaction.objectStore(QUEUE_STORE).put(mutation);
    await transactionDone(transaction);
  } finally { database.close(); }
}

export async function removeOfflineMutation(id: string): Promise<void> {
  const database = await openDatabase();
  try {
    const transaction = database.transaction(QUEUE_STORE, 'readwrite');
    transaction.objectStore(QUEUE_STORE).delete(id);
    await transactionDone(transaction);
  } finally { database.close(); }
}

export async function getCachedUser(): Promise<User | null> {
  const database = await openDatabase();
  try {
    const transaction = database.transaction(META_STORE, 'readonly');
    const value = await requestResult(transaction.objectStore(META_STORE).get('cached-user')) as MetaRecord | undefined;
    await transactionDone(transaction);
    return value?.value && typeof value.value === 'object' ? value.value as User : null;
  } finally { database.close(); }
}

export async function setCachedUser(user: User | null): Promise<void> {
  const database = await openDatabase();
  try {
    const transaction = database.transaction(META_STORE, 'readwrite');
    const store = transaction.objectStore(META_STORE);
    if (user) store.put({ key: 'cached-user', value: user } satisfies MetaRecord);
    else store.delete('cached-user');
    await transactionDone(transaction);
  } finally { database.close(); }
}

export async function getCachedApiResponse<T>(userId: string, path: string): Promise<T | null> {
  const database = await openDatabase();
  try {
    const transaction = database.transaction(META_STORE, 'readonly');
    const record = await requestResult(transaction.objectStore(META_STORE).get(`api:${userId}:${path}`)) as MetaRecord | undefined;
    await transactionDone(transaction);
    return record ? record.value as T : null;
  } finally { database.close(); }
}

export async function setCachedApiResponse(userId: string, path: string, response: unknown): Promise<void> {
  const database = await openDatabase();
  try {
    const transaction = database.transaction(META_STORE, 'readwrite');
    transaction.objectStore(META_STORE).put({ key: `api:${userId}:${path}`, value: response } satisfies MetaRecord);
    await transactionDone(transaction);
  } finally { database.close(); }
}
