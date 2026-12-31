import { getCachedApiResponse, setCachedApiResponse } from './offlineQueue';

/** Thin fetch wrapper with a consistent error type. All calls go to the same-origin /api proxy. */
export interface FieldError {
  field: string;
  message: string;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: { fields?: FieldError[]; [k: string]: unknown },
    public requestId?: string,
  ) {
    super(message);
  }
  /** Map of field → first message, for form display. */
  get fieldErrors(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const f of this.details?.fields ?? []) if (!out[f.field]) out[f.field] = f.message;
    return out;
  }
}

type Opts = { method?: string; body?: unknown; signal?: AbortSignal; idempotencyKey?: string };
let currentApiUserId: string | null = null;

export function setApiUserId(userId: string | null) {
  currentApiUserId = userId;
}

function isCacheableBookingRead(path: string, method: string) {
  if (method !== 'GET') return false;
  const pathname = path.split('?')[0] ?? path;
  return pathname === '/bookings' || /^\/bookings\/[^/]+$/.test(pathname);
}

function isCacheableStationRead(path: string, method: string) {
  if (method !== 'GET') return false;
  const pathname = path.split('?')[0] ?? path;
  return pathname === '/stations' || pathname.startsWith('/stations/');
}

export async function api<T = unknown>(path: string, opts: Opts = {}): Promise<T> {
  const method = opts.method ?? (opts.body !== undefined ? 'POST' : 'GET');
  const cacheUserId = isCacheableStationRead(path, method) ? 'public' : (currentApiUserId && isCacheableBookingRead(path, method) ? currentApiUserId : null);
  const cachePath = cacheUserId ? path : null;
  const getCached = async () => {
    if (!cachePath || !cacheUserId) return null;
    try { return await getCachedApiResponse<T>(cacheUserId, cachePath); } catch { return null; }
  };
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-RW1-Client': 'web',
        ...(opts.idempotencyKey ? { 'Idempotency-Key': opts.idempotencyKey } : {}),
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: opts.signal,
    });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    const cached = await getCached();
    if (cached !== null) return cached;
    throw new ApiError(0, 'NETWORK', 'Unable to reach the server. Check your connection and try again.');
  }
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status >= 500) {
      const cached = await getCached();
      if (cached !== null) return cached;
    }
    const err = data?.error;
    throw new ApiError(res.status, err?.code ?? 'HTTP_' + res.status, err?.message ?? `Request failed (${res.status})`, err?.details, err?.requestId);
  }
  if (cachePath && cacheUserId && data !== null) {
    await setCachedApiResponse(cacheUserId, cachePath, data).catch(() => undefined);
  }
  return data as T;
}

export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong');

export const isTemporaryApiFailure = (e: unknown) => e instanceof ApiError && (e.status === 0 || e.status === 408 || e.status === 425 || e.status === 429 || e.status >= 500);
