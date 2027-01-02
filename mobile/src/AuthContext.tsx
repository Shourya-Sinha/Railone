import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import CookieManager from '@preeternal/react-native-cookie-manager';
import { api, ApiError, isTemporaryApiFailure } from './api';
import { clearOfflineMpin, readOfflineMpin, saveOfflineMpin, verifyOfflineMpin } from './offlineAuth';
import { writeCachedWalletBalance } from './offlineQueue';
import { getApiBaseUrl, initializeApiConfig } from './config';
import type { User } from './types';

type RegisterPayload = { name: string; email: string; phone?: string; password: string };
type PhoneRegisterPayload = { name: string; phone: string; otp: string; mpin: string };
type MpinPayload = { phone: string; otp: string; mpin: string };
type OtpPurpose = 'REGISTER' | 'RESET_MPIN';
export interface RememberedAccount { phone: string; name: string }
type AuthValue = {
  user: User | null;
  unread: number;
  loading: boolean;
  onlineAuthenticated: boolean;
  offlineUnlocked: boolean;
  rememberedAccount: RememberedAccount | null;
  login: (email: string, password: string) => Promise<void>;
  loginMpin: (phone: string, mpin: string) => Promise<void>;
  reauthenticateOffline: () => Promise<boolean>;
  register: (payload: RegisterPayload) => Promise<void>;
  requestPhoneOtp: (phone: string, purpose: OtpPurpose) => Promise<void>;
  registerPhone: (payload: PhoneRegisterPayload) => Promise<void>;
  resetMpin: (payload: MpinPayload) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  updateUser: (user: User) => void;
};

const AuthContext = createContext<AuthValue | null>(null);
const CACHED_USER_KEY = 'railone.cachedUser.v1';
const REMEMBERED_ACCOUNT_KEY = 'railone.rememberedAccount.v1';

function parseRememberedAccount(raw: string | null): RememberedAccount | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<RememberedAccount>;
    if (typeof value.phone !== 'string' || !/^[6-9]\d{9}$/.test(value.phone) || typeof value.name !== 'string') return null;
    return { phone: value.phone, name: value.name.slice(0, 80) };
  } catch {
    return null;
  }
}

function parseCachedUser(raw: string | null): User | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<User>;
    if (typeof value.id !== 'string' || !value.id || typeof value.name !== 'string' ||
      (value.role !== 'USER' && value.role !== 'ADMIN') ||
      (typeof value.phone !== 'string' && value.phone !== null) ||
      typeof value.walletBalancePaise !== 'number' || !value.preferences || typeof value.preferences !== 'object' ||
      typeof value.createdAt !== 'string') return null;
    return value as User;
  } catch {
    return null;
  }
}

async function persistUser(user: User | null) {
  if (!user) {
    await AsyncStorage.removeItem(CACHED_USER_KEY);
    return;
  }
  // This cache only restores a local UI identity. It contains no password or session token and
  // never authorizes a server request; queue sync waits for a successful /auth/me response.
  await AsyncStorage.setItem(CACHED_USER_KEY, JSON.stringify(user));
  await writeCachedWalletBalance(user.id, user.walletBalancePaise).catch(() => undefined);
}

async function persistRememberedAccount(account: RememberedAccount | null) {
  if (!account) {
    await AsyncStorage.removeItem(REMEMBERED_ACCOUNT_KEY);
    return;
  }
  // Only display name and phone are remembered. The mPIN is never stored in AsyncStorage.
  await AsyncStorage.setItem(REMEMBERED_ACCOUNT_KEY, JSON.stringify(account));
}

export function AuthProvider({ children }: React.PropsWithChildren) {
  const [user, setUser] = useState<User | null>(null);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [onlineAuthenticated, setOnlineAuthenticated] = useState(false);
  const [offlineUnlocked, setOfflineUnlocked] = useState(false);
  const [rememberedAccount, setRememberedAccount] = useState<RememberedAccount | null>(null);
  const offlineMpin = useRef<{ phone: string } | null>(null);
  const reauthentication = useRef<Promise<boolean> | null>(null);

  const refresh = useCallback(async () => {
    try {
      const response = await api<{ user: User; unreadNotifications: number }>('/auth/me');
      setUser(response.user);
      setUnread(response.unreadNotifications ?? 0);
      setOnlineAuthenticated(true);
      setOfflineUnlocked(false);
      offlineMpin.current = null;
      await persistUser(response.user);
      if (response.user.phone && response.user.mpinEnabled !== false) {
        const account = { phone: response.user.phone, name: response.user.name };
        setRememberedAccount(account);
        await persistRememberedAccount(account);
      } else {
        setRememberedAccount(null);
        await persistRememberedAccount(null);
      }
    } catch (error) {
      setOnlineAuthenticated(false);
      if (error instanceof ApiError && error.status === 401 && !offlineMpin.current) {
        setUser(null);
        setUnread(0);
        await persistUser(null);
      }
      // A 401 from /auth/me does not invalidate a locally verified mPIN. Preserve that
      // local-only session until /auth/login-mpin itself can confirm or reject it.
    }
  }, []);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        await initializeApiConfig();
        const [cachedRaw, rememberedRaw] = await Promise.all([
          AsyncStorage.getItem(CACHED_USER_KEY),
          AsyncStorage.getItem(REMEMBERED_ACCOUNT_KEY),
        ]);
        const cached = parseCachedUser(cachedRaw);
        if (cachedRaw && !cached) await persistUser(null).catch(() => undefined);
        const remembered = parseRememberedAccount(rememberedRaw) ?? (cached?.mpinEnabled && cached.phone ? { phone: cached.phone, name: cached.name } : null);
        if (alive) setRememberedAccount(remembered);

        if (remembered) {
          // Keep the UI locked until the user enters mPIN. Preserve the last confirmed
          // profile for a later local unlock, but remove any cookie session from this process.
          if (alive) { setUser(null); setUnread(0); setOnlineAuthenticated(false); setOfflineUnlocked(false); }
          await CookieManager.clearByName(getApiBaseUrl(), 'rw1_session').catch(() => false);
        } else if (alive && cached) {
          setUser(cached);
        }
        if (alive) setLoading(false);
        if (alive && !remembered) void refresh();
      } catch {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [refresh]);

  const rememberUser = useCallback(async (next: User) => {
    if (!next.phone || next.mpinEnabled === false) {
      setRememberedAccount(null);
      await persistRememberedAccount(null).catch(() => undefined);
      return;
    }
    const account = { phone: next.phone, name: next.name };
    setRememberedAccount(account);
    await persistRememberedAccount(account).catch(() => undefined);
  }, []);

  const confirmNativeSession = useCallback(async (expectedPhone?: string): Promise<User> => {
    // React Native networking persists Set-Cookie in the platform cookie store.
    // Flush Android's native jar before the follow-up request and never copy the token into JS storage.
    await CookieManager.flush().catch(() => undefined);
    const response = await api<{ user: User; unreadNotifications: number }>('/auth/me');
    if (expectedPhone && response.user.phone !== expectedPhone) {
      throw new ApiError(401, 'ACCOUNT_MISMATCH', 'The signed-in account does not match the saved phone number.');
    }
    setUser(response.user);
    setUnread(response.unreadNotifications ?? 0);
    setOnlineAuthenticated(true);
    setOfflineUnlocked(false);
    offlineMpin.current = null;
      await persistUser(response.user).catch(() => undefined);
      await rememberUser(response.user);
      return response.user;
  }, [rememberUser]);

  const login = useCallback(async (email: string, password: string) => {
    await api<{ user: User }>('/auth/login', { body: { email, password } });
    await confirmNativeSession();
  }, [confirmNativeSession]);

  const loginMpin = useCallback(async (phone: string, mpin: string) => {
    let loginEndpointAccepted = false;
    try {
      await api<{ user: User }>('/auth/login-mpin', { body: { phone, mpin } });
      loginEndpointAccepted = true;
      await confirmNativeSession(phone);
      // Provision offline unlock only after the API and /auth/me both verified this account.
      await saveOfflineMpin(phone, mpin);
      offlineMpin.current = null;
    } catch (error) {
      if (!isTemporaryApiFailure(error)) {
        // A server 401 for the exact locally saved code means that credential is stale
        // (for example, the mPIN was reset on another device). Do not keep unlocking with it.
        if (!loginEndpointAccepted && error instanceof ApiError && error.status === 401 && await verifyOfflineMpin(phone, mpin)) {
          await clearOfflineMpin();
        }
        throw error;
      }

      // The login endpoint may have set a cookie before the follow-up request failed.
      // Do not leave an unconfirmed cookie session active during local-only access.
      await CookieManager.clearByName(getApiBaseUrl(), 'rw1_session').catch(() => false);
      const verified = await verifyOfflineMpin(phone, mpin);
      if (!verified) {
        throw new ApiError(0, 'OFFLINE_MPIN_UNVERIFIED', 'Could not verify this mPIN offline. Connect to the server and try again.');
      }
      const cached = parseCachedUser(await AsyncStorage.getItem(CACHED_USER_KEY));
      if (!cached || cached.phone !== phone) {
        throw new ApiError(0, 'OFFLINE_PROFILE_UNAVAILABLE', 'Your offline profile is unavailable. Connect to the server and sign in again.');
      }

      // This opens only a local UI identity. It is not a server session and must not
      // authorize mutations or queue synchronization until reauthentication succeeds.
      setUser(cached);
      setUnread(0);
      setOnlineAuthenticated(false);
      setOfflineUnlocked(true);
      offlineMpin.current = { phone };
    }
  }, [confirmNativeSession]);

  const reauthenticateOffline = useCallback((): Promise<boolean> => {
    if (reauthentication.current) return reauthentication.current;
    const credentials = offlineMpin.current;
    if (!offlineUnlocked || !credentials) return Promise.resolve(false);

    const task = (async () => {
      try {
        const mpin = await readOfflineMpin(credentials.phone);
        if (!mpin) return false;
        await api<{ user: User }>('/auth/login-mpin', { body: { phone: credentials.phone, mpin } });
        const confirmedUser = await confirmNativeSession(credentials.phone);
        await saveOfflineMpin(credentials.phone, mpin);
        if (!confirmedUser.phone || confirmedUser.phone !== credentials.phone) return false;
        return true;
      } catch (error) {
        await CookieManager.clearByName(getApiBaseUrl(), 'rw1_session').catch(() => false);
        if (error instanceof ApiError && error.status === 401) {
          offlineMpin.current = null;
          await clearOfflineMpin();
          setUser(null);
          setUnread(0);
          setOnlineAuthenticated(false);
          setOfflineUnlocked(false);
          await persistUser(null).catch(() => undefined);
        }
        // A temporary server failure leaves the local-only session and queued changes intact.
        return false;
      }
    })();
    reauthentication.current = task;
    void task.finally(() => {
      if (reauthentication.current === task) reauthentication.current = null;
    });
    return task;
  }, [confirmNativeSession, offlineUnlocked]);

  const register = useCallback(async (payload: RegisterPayload) => {
    await api<{ user: User }>('/auth/register', { body: payload });
    await confirmNativeSession();
  }, [confirmNativeSession]);

  const requestPhoneOtp = useCallback(async (phone: string, purpose: OtpPurpose) => {
    await api('/auth/otp/request', { body: { phone, purpose } });
  }, []);

  const registerPhone = useCallback(async (payload: PhoneRegisterPayload) => {
    await api<{ user: User }>('/auth/register-phone', { body: payload });
    await confirmNativeSession(payload.phone);
    await saveOfflineMpin(payload.phone, payload.mpin);
  }, [confirmNativeSession]);

  const resetMpin = useCallback(async (payload: MpinPayload) => {
    await api('/auth/mpin/reset', { body: payload });
    offlineMpin.current = null;
    await clearOfflineMpin();
    setOfflineUnlocked(false);
  }, []);

  const logout = useCallback(async () => {
    const serverLogout = api('/auth/logout', { method: 'POST' }).catch(() => undefined);
    offlineMpin.current = null;
    await clearOfflineMpin();
    await persistUser(null);
    setUser(null);
    setUnread(0);
    setOnlineAuthenticated(false);
    setOfflineUnlocked(false);
    await CookieManager.clearByName(getApiBaseUrl(), 'rw1_session').catch(() => false);
    await serverLogout;
  }, []);

  const updateUser = useCallback((next: User) => {
    setUser(next);
    void persistUser(next);
    void rememberUser(next);
  }, [rememberUser]);

  const value = useMemo(() => ({ user, unread, loading, onlineAuthenticated, offlineUnlocked, rememberedAccount, login, loginMpin, reauthenticateOffline, register, requestPhoneOtp, registerPhone, resetMpin, logout, refresh, updateUser }), [
    user, unread, loading, onlineAuthenticated, offlineUnlocked, rememberedAccount, login, loginMpin, reauthenticateOffline, register, requestPhoneOtp, registerPhone, resetMpin, logout, refresh, updateUser,
  ]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be inside AuthProvider');
  return value;
}
