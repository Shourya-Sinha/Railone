import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError, setApiUserId } from '@/lib/api';
import type { User } from '@/lib/types';
import { getCachedUser, setCachedUser } from '@/lib/offlineQueue';

interface MeResponse { user: User; unreadNotifications: number }
interface AuthCtx {
  user: User | null;
  unread: number;
  loading: boolean;
  onlineAuthenticated: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (data: { name: string; email: string; phone?: string; password: string }) => Promise<User>;
  logout: () => Promise<void>;
  refresh: () => void;
  updateUser: (user: User) => void;
}

const Ctx = createContext<AuthCtx | null>(null);
export const ME_KEY = ['me'];

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [cachedUser, setCachedUserState] = useState<User | null>(null);
  const [cacheLoaded, setCacheLoaded] = useState(false);
  const me = useQuery({
    queryKey: ME_KEY,
    queryFn: async () => {
      try {
        return await api<MeResponse>('/auth/me');
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return null;
        throw e;
      }
    },
    staleTime: 30_000,
    retry: 1,
  });

  useEffect(() => {
    let active = true;
    void getCachedUser()
      .then((user) => { if (active) { setCachedUserState(user); setApiUserId(user?.id ?? null); } })
      .catch(() => undefined)
      .finally(() => { if (active) setCacheLoaded(true); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (me.data === undefined) return;
    const user = me.data?.user ?? null;
    setCachedUserState(user);
    setApiUserId(user?.id ?? null);
    void setCachedUser(user).catch(() => undefined);
  }, [me.data]);

  /**
   * After sign-in/registration: drop any cached data from a previous session, then load the
   * new user into the *existing* ['me'] entry so the mounted observer is notified.
   * (qc.clear() would orphan that observer and leave the UI thinking we are signed out.)
   */
  const resetForSession = useCallback(async () => {
    qc.removeQueries({ predicate: (q) => q.queryKey[0] !== ME_KEY[0] });
    qc.setQueryData(ME_KEY, await api<MeResponse>('/auth/me'));
  }, [qc]);

  const login = useCallback(async (email: string, password: string) => {
    const r = await api<{ user: User }>('/auth/login', { body: { email, password } });
    await resetForSession();
    return r.user;
  }, [resetForSession]);

  const register = useCallback(async (data: { name: string; email: string; phone?: string; password: string }) => {
    const r = await api<{ user: User }>('/auth/register', { body: data });
    await resetForSession();
    return r.user;
  }, [resetForSession]);

  const logout = useCallback(async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
    // Keep the ['me'] cache entry (AuthProvider observes it) and drop everything else.
    qc.removeQueries({ predicate: (q) => q.queryKey[0] !== ME_KEY[0] });
    qc.setQueryData(ME_KEY, null);
    setCachedUserState(null);
    setApiUserId(null);
    void setCachedUser(null).catch(() => undefined);
  }, [qc]);

  const updateUser = useCallback((user: User) => {
    setCachedUserState(user);
    setApiUserId(user.id);
    qc.setQueryData<MeResponse | null>(ME_KEY, (current) => current ? { ...current, user } : current);
    void setCachedUser(user).catch(() => undefined);
  }, [qc]);

  const resolvedUser = me.data === undefined ? cachedUser : me.data?.user ?? null;
  const value: AuthCtx = {
    user: resolvedUser,
    unread: me.data?.unreadNotifications ?? 0,
    loading: me.isPending && (!cacheLoaded || !cachedUser),
    onlineAuthenticated: !!me.data?.user && !me.isError,
    login,
    register,
    logout,
    refresh: () => void qc.invalidateQueries({ queryKey: ME_KEY }),
    updateUser,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth must be used inside AuthProvider');
  return c;
}
