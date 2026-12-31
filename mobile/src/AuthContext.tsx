import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import CookieManager from '@preeternal/react-native-cookie-manager';
import { api, ApiError } from './api';
import { getApiBaseUrl, initializeApiConfig } from './config';
import type { User } from './types';

type RegisterPayload = { name: string; email: string; phone?: string; password: string };
type AuthValue = {
  user: User | null;
  unread: number;
  loading: boolean;
  onlineAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: RegisterPayload) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  updateUser: (user: User) => void;
};

const AuthContext = createContext<AuthValue | null>(null);
const CACHED_USER_KEY = 'railwayone.cachedUser.v1';

async function persistUser(user: User | null) {
  if (!user) {
    await AsyncStorage.removeItem(CACHED_USER_KEY);
    return;
  }
  // This cache only restores a local UI identity. It contains no password or session token and
  // never authorizes a server request; queue sync waits for a successful /auth/me response.
  await AsyncStorage.setItem(CACHED_USER_KEY, JSON.stringify(user));
}

export function AuthProvider({ children }: React.PropsWithChildren) {
  const [user, setUser] = useState<User | null>(null);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [onlineAuthenticated, setOnlineAuthenticated] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const response = await api<{ user: User; unreadNotifications: number }>('/auth/me');
      setUser(response.user);
      setUnread(response.unreadNotifications ?? 0);
      setOnlineAuthenticated(true);
      await persistUser(response.user);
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
        const cached = await AsyncStorage.getItem(CACHED_USER_KEY);
        if (alive && cached) {
          try { setUser(JSON.parse(cached) as User); } catch { await persistUser(null); }
        }
      } finally {
        if (alive) setLoading(false);
      }
      if (alive) void refresh();
    })().catch(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [refresh]);

  const confirmNativeSession = useCallback(async () => {
    // React Native networking persists Set-Cookie in the platform cookie store.
    // Flush Android's native jar before the follow-up request and never copy the token into JS storage.
    await CookieManager.flush().catch(() => undefined);
    const response = await api<{ user: User; unreadNotifications: number }>('/auth/me');
    setUser(response.user);
    setUnread(response.unreadNotifications ?? 0);
    setOnlineAuthenticated(true);
    await persistUser(response.user);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    await api<{ user: User }>('/auth/login', { body: { email, password } });
    await confirmNativeSession();
  }, [confirmNativeSession]);

  const register = useCallback(async (payload: RegisterPayload) => {
    await api<{ user: User }>('/auth/register', { body: payload });
    await confirmNativeSession();
  }, [confirmNativeSession]);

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
  }, []);

  const value = useMemo(() => ({ user, unread, loading, onlineAuthenticated, login, register, logout, refresh, updateUser }), [
    user, unread, loading, onlineAuthenticated, login, register, logout, refresh, updateUser,
  ]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be inside AuthProvider');
  return value;
}
