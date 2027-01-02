import AsyncStorage from '@react-native-async-storage/async-storage';
import type { FareQuote, Station, TrainType } from './types';

const QUEUE_KEY = 'railwayone.offlineMutations.v1';
const STATION_CACHE_KEY = 'railwayone.stationCache.v1';
const WALLET_CACHE_PREFIX = 'railwayone.cachedWallet.v1:';
const OFFLINE_DEMO_CREDIT_PREFIX = 'railwayone.offlineDemoCredits.v1:';
const FARE_QUOTE_CACHE_PREFIX = 'railwayone.cachedFareQuote.v1:';

export const MIN_WALLET_TOPUP_PAISE = 10_000;
export const MAX_WALLET_TOPUP_PAISE = 1_000_000;
export const MAX_DEMO_WALLET_BALANCE_PAISE = 2_000_000;
export const MAX_PENDING_OFFLINE_BOOKINGS = 1_000;
export type OfflineFareKey =
  | { type: 'UNRESERVED'; from: string; to: string; trainType: TrainType }
  | { type: 'PLATFORM'; station: string };

export interface CachedWalletBalance {
  balancePaise: number;
  updatedAt: string;
}

export interface OfflineDemoWalletCredit {
  id: string;
  amountPaise: number;
  createdAt: string;
}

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
  /** Local, unapproved fare estimate; never sent to the server as a booking amount. */
  localEstimatedTotalPaise?: number;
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
        typeof item.createdAt === 'string' && Number.isInteger(item.attempts) && (item.attempts ?? -1) >= 0 &&
        (item.localEstimatedTotalPaise === undefined ||
          (Number.isSafeInteger(item.localEstimatedTotalPaise) && (item.localEstimatedTotalPaise ?? -1) >= 0));
    });
  } catch {
    return [];
  }
}

export async function writeOfflineMutations(items: OfflineMutation[]): Promise<void> {
  await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(items));
}

export function countPendingOfflineBookings(items: OfflineMutation[], userId: string): number {
  return items.filter((item) => item.userId === userId &&
    (item.operation === 'BOOKING_UNRESERVED' || item.operation === 'BOOKING_PLATFORM') &&
    (item.state === 'PENDING' || item.state === 'SYNCING')).length;
}

/** Pending local drafts reserve their estimate; an unpriced draft conservatively reserves the full balance. */
export function getOfflineWalletReservationPaise(items: OfflineMutation[], userId: string, balancePaise: number): number {
  if (!Number.isSafeInteger(balancePaise) || balancePaise <= 0) return 0;
  let reservedPaise = 0;
  for (const item of items) {
    if (item.userId !== userId ||
      (item.operation !== 'BOOKING_UNRESERVED' && item.operation !== 'BOOKING_PLATFORM') ||
      (item.state !== 'PENDING' && item.state !== 'SYNCING')) continue;
    if (item.localEstimatedTotalPaise === undefined) return balancePaise;
    reservedPaise += item.localEstimatedTotalPaise;
    if (!Number.isSafeInteger(reservedPaise) || reservedPaise >= balancePaise) return balancePaise;
  }
  return reservedPaise;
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

function cachedWalletKey(userId: string) {
  return `${WALLET_CACHE_PREFIX}${encodeURIComponent(userId)}`;
}

export async function readCachedWalletBalance(userId: string): Promise<CachedWalletBalance | null> {
  const raw = await AsyncStorage.getItem(cachedWalletKey(userId));
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<CachedWalletBalance>;
    if (typeof value.balancePaise !== 'number' || !Number.isSafeInteger(value.balancePaise) ||
      value.balancePaise < 0 || typeof value.updatedAt !== 'string') return null;
    return { balancePaise: value.balancePaise, updatedAt: value.updatedAt };
  } catch {
    return null;
  }
}

export async function writeCachedWalletBalance(userId: string, balancePaise: number): Promise<void> {
  if (!Number.isSafeInteger(balancePaise) || balancePaise < 0) return;
  await AsyncStorage.setItem(cachedWalletKey(userId), JSON.stringify({ balancePaise, updatedAt: new Date().toISOString() }));
}

function offlineDemoCreditKey(userId: string) {
  return `${OFFLINE_DEMO_CREDIT_PREFIX}${encodeURIComponent(userId)}`;
}

export async function readOfflineDemoWalletCredits(userId: string): Promise<OfflineDemoWalletCredit[]> {
  if (!userId) return [];
  const raw = await AsyncStorage.getItem(offlineDemoCreditKey(userId));
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is OfflineDemoWalletCredit => {
      if (!item || typeof item !== 'object') return false;
      const credit = item as Partial<OfflineDemoWalletCredit>;
      return typeof credit.id === 'string' && credit.id.length > 0 &&
        Number.isSafeInteger(credit.amountPaise) && (credit.amountPaise ?? 0) >= MIN_WALLET_TOPUP_PAISE &&
        (credit.amountPaise ?? 0) <= MAX_WALLET_TOPUP_PAISE && typeof credit.createdAt === 'string';
    });
  } catch {
    return [];
  }
}

export function getOfflineDemoWalletCreditTotalPaise(credits: OfflineDemoWalletCredit[]): number {
  let total = 0;
  for (const credit of credits) {
    total += credit.amountPaise;
    if (!Number.isSafeInteger(total) || total >= MAX_DEMO_WALLET_BALANCE_PAISE) return MAX_DEMO_WALLET_BALANCE_PAISE;
  }
  return total;
}

/** Add device-only simulated credits. This ledger is never sent to the server. */
export async function addOfflineDemoWalletCredit(
  userId: string,
  amountPaise: number,
  serverBalancePaise: number,
): Promise<OfflineDemoWalletCredit> {
  if (!userId) throw new Error('Sign in before adding offline demo credits.');
  if (!Number.isSafeInteger(amountPaise) || amountPaise < MIN_WALLET_TOPUP_PAISE || amountPaise > MAX_WALLET_TOPUP_PAISE) {
    throw new Error('Enter an offline demo top-up between ₹100 and ₹10,000.');
  }
  if (!Number.isSafeInteger(serverBalancePaise) || serverBalancePaise < 0) {
    throw new Error('A valid saved wallet balance is required for an offline demo top-up.');
  }
  const credits = await readOfflineDemoWalletCredits(userId);
  const localBalancePaise = getOfflineDemoWalletCreditTotalPaise(credits);
  if (serverBalancePaise + localBalancePaise + amountPaise > MAX_DEMO_WALLET_BALANCE_PAISE) {
    throw new Error('The demo wallet balance cannot exceed ₹20,000.');
  }
  const credit: OfflineDemoWalletCredit = {
    id: createMutationId(),
    amountPaise,
    createdAt: new Date().toISOString(),
  };
  await AsyncStorage.setItem(offlineDemoCreditKey(userId), JSON.stringify([...credits, credit]));
  return credit;
}

function cachedFareQuoteKey(key: OfflineFareKey) {
  const normalized = key.type === 'UNRESERVED'
    ? { ...key, from: key.from.trim().toUpperCase(), to: key.to.trim().toUpperCase() }
    : { ...key, station: key.station.trim().toUpperCase() };
  return `${FARE_QUOTE_CACHE_PREFIX}${encodeURIComponent(JSON.stringify(normalized))}`;
}

function isFareQuote(value: unknown): value is FareQuote {
  if (!value || typeof value !== 'object') return false;
  const quote = value as Partial<FareQuote>;
  return typeof quote.fareTableVersion === 'string' && typeof quote.disclaimer === 'string' &&
    typeof quote.classCode === 'string' && typeof quote.perAdultPaise === 'number' && Number.isSafeInteger(quote.perAdultPaise) && quote.perAdultPaise >= 0 &&
    typeof quote.perChildPaise === 'number' && Number.isSafeInteger(quote.perChildPaise) && quote.perChildPaise >= 0 &&
    typeof quote.totalPaise === 'number' && Number.isSafeInteger(quote.totalPaise) && quote.totalPaise >= 0 &&
    Array.isArray(quote.lines) && quote.lines.every((line) => !!line && typeof line.label === 'string' &&
      Number.isSafeInteger(line.quantity) && line.quantity >= 0 && Number.isSafeInteger(line.unitPaise) && line.unitPaise >= 0 &&
      Number.isSafeInteger(line.amountPaise) && line.amountPaise >= 0);
}

export async function readCachedFareQuote(key: OfflineFareKey): Promise<FareQuote | null> {
  const raw = await AsyncStorage.getItem(cachedFareQuoteKey(key));
  if (!raw) return null;
  try {
    const quote: unknown = JSON.parse(raw);
    return isFareQuote(quote) ? quote : null;
  } catch {
    return null;
  }
}

export async function writeCachedFareQuote(key: OfflineFareKey, quote: FareQuote): Promise<void> {
  await AsyncStorage.setItem(cachedFareQuoteKey(key), JSON.stringify(quote));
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
