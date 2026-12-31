import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Station } from './types';

const QUEUE_KEY = 'railwayone.offlineMutations.v1';
const STATION_CACHE_KEY = 'railwayone.stationCache.v1';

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

const VALID_OPERATIONS = new Set<OfflineOperation>(['BOOKING_UNRESERVED', 'BOOKING_PLATFORM', 'PROFILE_PATCH', 'BOOKING_CANCEL']);
const VALID_STATES = new Set<OfflineMutationState>(['PENDING', 'SYNCING', 'SYNCED', 'REJECTED']);

export function createMutationId(): string {
  const hex = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16));
  hex[12] = '4';
  hex[16] = ((Number.parseInt(hex[16]!, 16) & 0x3) | 0x8).toString(16);
  const value = hex.join('');
  return `${value.slice(0, 8)}-${value.slice(8, 12)}-${value.slice(12, 16)}-${value.slice(16, 20)}-${value.slice(20)}`;
}

export async function readOfflineMutations(): Promise<OfflineMutation[]> {
  const raw = await AsyncStorage.getItem(QUEUE_KEY);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((value): value is OfflineMutation => {
      if (!value || typeof value !== 'object') return false;
      const item = value as Partial<OfflineMutation>;
      return typeof item.id === 'string' && typeof item.userId === 'string' && item.userId.length > 0 &&
        VALID_OPERATIONS.has(item.operation as OfflineOperation) && VALID_STATES.has(item.state as OfflineMutationState) &&
        !!item.payload && typeof item.payload === 'object' && !Array.isArray(item.payload) &&
        typeof item.createdAt === 'string' && Number.isInteger(item.attempts) && (item.attempts ?? -1) >= 0;
    });
  } catch {
    return [];
  }
}

export async function writeOfflineMutations(items: OfflineMutation[]): Promise<void> {
  await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(items));
}

export async function readCachedStations(): Promise<Station[]> {
  const raw = await AsyncStorage.getItem(STATION_CACHE_KEY);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed as Station[] : [];
  } catch {
    return [];
  }
}

export async function writeCachedStations(stations: Station[]): Promise<void> {
  await AsyncStorage.setItem(STATION_CACHE_KEY, JSON.stringify(stations));
}

function cachedBookingKey(userId: string, path: string) {
  return `railwayone.cachedBookings.v1:${userId}:${encodeURIComponent(path)}`;
}

export async function readCachedBookingResponse<T>(userId: string, path: string): Promise<T | null> {
  const raw = await AsyncStorage.getItem(cachedBookingKey(userId, path));
  if (!raw) return null;
  try { return JSON.parse(raw) as T; } catch { return null; }
}

export async function writeCachedBookingResponse(userId: string, path: string, value: unknown): Promise<void> {
  await AsyncStorage.setItem(cachedBookingKey(userId, path), JSON.stringify(value));
}
