import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import CookieManager from '@preeternal/react-native-cookie-manager';
import { api, ApiError } from './api';
import { getApiBaseUrl, initializeApiConfig } from './config';
import type { User } from './types';

type RegisterPayload = { name: string; email: string; phone?: string; password: string };
type AuthValue = {
  user: User | null;
  unread: number;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: RegisterPayload) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
};

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: React.PropsWithChildren) {
  const [user, setUser] = useState<User | null>(null);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const response = await api<{ user: User; unreadNotifications: number }>('/auth/me');
      setUser(response.user);
      setUnread(response.unreadNotifications ?? 0);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setUser(null);
        setUnread(0);
      }
      // Keep an existing signed-in UI during transient network/server errors; a cold launch starts anonymous.
    }
  }, []);

  useEffect(() => {
    let alive = true;
    void initializeApiConfig()
      .then(refresh)
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [refresh]);

  const confirmNativeSession = useCallback(async () => {
    // React Native networking persists Set-Cookie in the platform cookie store.
    // Flush Android's native jar before the follow-up request and never copy the token into JS storage.
    await CookieManager.flush().catch(() => undefined);
    const response = await api<{ user: User; unreadNotifications: number }>('/auth/me');
    setUser(response.user);
    setUnread(response.unreadNotifications ?? 0);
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
    setUser(null);
    setUnread(0);
  }, []);

  const value = useMemo(() => ({ user, unread, loading, login, register, logout, refresh }), [user, unread, loading, login, register, logout, refresh]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be inside AuthProvider');
  return value;
}
