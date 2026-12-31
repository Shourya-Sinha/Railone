import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import CookieManager from '@preeternal/react-native-cookie-manager';
import { api, ApiError } from './api';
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
  rememberedAccount: RememberedAccount | null;
  login: (email: string, password: string) => Promise<void>;
  loginMpin: (phone: string, mpin: string) => Promise<void>;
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

async function persistUser(user: User | null) {
  if (!user) {
    await AsyncStorage.removeItem(CACHED_USER_KEY);
    return;
  }
  // This cache only restores a local UI identity. It contains no password or session token and
  // never authorizes a server request; queue sync waits for a successful /auth/me response.
  await AsyncStorage.setItem(CACHED_USER_KEY, JSON.stringify(user));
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
  const [rememberedAccount, setRememberedAccount] = useState<RememberedAccount | null>(null);

  const refresh = useCallback(async () => {
    try {
      const response = await api<{ user: User; unreadNotifications: number }>('/auth/me');
      setUser(response.user);
      setUnread(response.unreadNotifications ?? 0);
      setOnlineAuthenticated(true);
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
      if (error instanceof ApiError && error.status === 401) {
        setUser(null);
        setUnread(0);
        await persistUser(null);
      }
      // Preserve a cached/in-memory identity during network or server failures for offline draft use.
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
        let cached: User | null = null;
        try { cached = cachedRaw ? JSON.parse(cachedRaw) as User : null; } catch { await persistUser(null); }
        const remembered = parseRememberedAccount(rememberedRaw) ?? (cached?.mpinEnabled && cached.phone ? { phone: cached.phone, name: cached.name } : null);
        if (alive) setRememberedAccount(remembered);

        if (remembered) {
          // A remembered phone is display-only. End any persisted cookie session and require
          // a fresh server-verified mPIN whenever the native app starts.
          if (alive) { setUser(null); setUnread(0); setOnlineAuthenticated(false); }
          await persistUser(null).catch(() => undefined);
          await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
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

  const confirmNativeSession = useCallback(async () => {
    // React Native networking persists Set-Cookie in the platform cookie store.
    // Flush Android's native jar before the follow-up request and never copy the token into JS storage.
    await CookieManager.flush().catch(() => undefined);
    const response = await api<{ user: User; unreadNotifications: number }>('/auth/me');
    setUser(response.user);
    setUnread(response.unreadNotifications ?? 0);
    setOnlineAuthenticated(true);
    await persistUser(response.user);
    await rememberUser(response.user);
  }, [rememberUser]);

  const login = useCallback(async (email: string, password: string) => {
    await api<{ user: User }>('/auth/login', { body: { email, password } });
    await confirmNativeSession();
  }, [confirmNativeSession]);

  const loginMpin = useCallback(async (phone: string, mpin: string) => {
    await api<{ user: User }>('/auth/login-mpin', { body: { phone, mpin } });
    await confirmNativeSession();
  }, [confirmNativeSession]);

  const register = useCallback(async (payload: RegisterPayload) => {
    await api<{ user: User }>('/auth/register', { body: payload });
    await confirmNativeSession();
  }, [confirmNativeSession]);

  const requestPhoneOtp = useCallback(async (phone: string, purpose: OtpPurpose) => {
    await api('/auth/otp/request', { body: { phone, purpose } });
  }, []);

  const registerPhone = useCallback(async (payload: PhoneRegisterPayload) => {
    await api<{ user: User }>('/auth/register-phone', { body: payload });
    await confirmNativeSession();
  }, [confirmNativeSession]);

  const resetMpin = useCallback(async (payload: MpinPayload) => {
    await api('/auth/mpin/reset', { body: payload });
  }, []);

  const logout = useCallback(async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
    await CookieManager.clearByName(getApiBaseUrl(), 'rw1_session').catch(() => false);
    await persistUser(null);
    setUser(null);
    setUnread(0);
    setOnlineAuthenticated(false);
  }, []);

  const updateUser = useCallback((next: User) => {
    setUser(next);
    void persistUser(next);
    void rememberUser(next);
  }, [rememberUser]);

  const value = useMemo(() => ({ user, unread, loading, onlineAuthenticated, rememberedAccount, login, loginMpin, register, requestPhoneOtp, registerPhone, resetMpin, logout, refresh, updateUser }), [
    user, unread, loading, onlineAuthenticated, rememberedAccount, login, loginMpin, register, requestPhoneOtp, registerPhone, resetMpin, logout, refresh, updateUser,
  ]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be inside AuthProvider');
  return value;
}
