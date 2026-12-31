import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError, setApiUserId } from '@/lib/api';
import type { User } from '@/lib/types';
import { getCachedUser, setCachedUser } from '@/lib/offlineQueue';

interface MeResponse { user: User; unreadNotifications: number }
export interface RememberedAccount { phone: string; name: string }
type OtpPurpose = 'REGISTER' | 'RESET_MPIN';
interface AuthCtx {
  user: User | null;
  unread: number;
  loading: boolean;
  onlineAuthenticated: boolean;
  rememberedAccount: RememberedAccount | null;
  login: (email: string, password: string) => Promise<User>;
  loginMpin: (phone: string, mpin: string) => Promise<User>;
  register: (data: { name: string; email: string; phone?: string; password: string }) => Promise<User>;
  requestPhoneOtp: (phone: string, purpose: OtpPurpose) => Promise<void>;
  registerPhone: (data: { name: string; phone: string; otp: string; mpin: string }) => Promise<User>;
  resetMpin: (data: { phone: string; otp: string; mpin: string }) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => void;
  updateUser: (user: User) => void;
}

const Ctx = createContext<AuthCtx | null>(null);
export const ME_KEY = ['me'];
const REMEMBERED_ACCOUNT_KEY = 'railone.remembered-account.v1';

function readRememberedAccount(): RememberedAccount | null {
  try {
    const raw = localStorage.getItem(REMEMBERED_ACCOUNT_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<RememberedAccount>;
    if (typeof value.phone !== 'string' || !/^[6-9]\d{9}$/.test(value.phone) || typeof value.name !== 'string') return null;
    return { phone: value.phone, name: value.name.slice(0, 80) };
  } catch {
    return null;
  }
}

function persistRememberedAccount(account: RememberedAccount | null) {
  try {
    if (!account) localStorage.removeItem(REMEMBERED_ACCOUNT_KEY);
    else localStorage.setItem(REMEMBERED_ACCOUNT_KEY, JSON.stringify(account));
  } catch {
    // Remembering a phone is a convenience only; server sessions remain authoritative.
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [cachedUser, setCachedUserState] = useState<User | null>(null);
  const [cacheLoaded, setCacheLoaded] = useState(false);
  const [startupReady, setStartupReady] = useState(false);
  const [forceMpinLogin, setForceMpinLogin] = useState(false);
  const [rememberedAccount, setRememberedAccount] = useState<RememberedAccount | null>(readRememberedAccount);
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
    enabled: startupReady && !forceMpinLogin,
  });

  const rememberUser = useCallback((user: User) => {
    if (!user.phone || user.mpinEnabled === false) {
      setRememberedAccount(null);
      persistRememberedAccount(null);
      return;
    }
    const account = { phone: user.phone, name: user.name };
    setRememberedAccount(account);
    persistRememberedAccount(account);
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      const [cached, storedRemembered] = await Promise.all([
        getCachedUser().catch(() => null),
        Promise.resolve(readRememberedAccount()),
      ]);
      if (!active) return;
      const remembered = storedRemembered ?? (cached?.mpinEnabled && cached.phone ? { phone: cached.phone, name: cached.name } : null);
      setRememberedAccount(remembered);
      if (remembered) {
        // A remembered phone is only a hint, never an authenticated session. End any
        // persistent cookie session and require a fresh mPIN on every new web visit.
        persistRememberedAccount(remembered);
        setForceMpinLogin(true);
        setCachedUserState(null);
        setApiUserId(null);
        await setCachedUser(null).catch(() => undefined);
        qc.setQueryData(ME_KEY, null);
        await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
      } else {
        setCachedUserState(cached);
        setApiUserId(cached?.id ?? null);
      }
      if (active) {
        setCacheLoaded(true);
        setStartupReady(true);
      }
    })().catch(() => {
      if (active) { setCacheLoaded(true); setStartupReady(true); }
    });
    return () => { active = false; };
  }, [qc]);

  useEffect(() => {
    if (me.data === undefined) return;
    const user = me.data?.user ?? null;
    setCachedUserState(user);
    setApiUserId(user?.id ?? null);
    void setCachedUser(user).catch(() => undefined);
    if (user) rememberUser(user);
  }, [me.data, rememberUser]);

  /**
   * After sign-in/registration: drop any cached data from a previous session, then load the
   * new user into the *existing* ['me'] entry so the mounted observer is notified.
   * (qc.clear() would orphan that observer and leave the UI thinking we are signed out.)
   */
  const resetForSession = useCallback(async () => {
    qc.removeQueries({ predicate: (q) => q.queryKey[0] !== ME_KEY[0] });
    qc.setQueryData(ME_KEY, await api<MeResponse>('/auth/me'));
    setForceMpinLogin(false);
  }, [qc]);

  const login = useCallback(async (email: string, password: string) => {
    const r = await api<{ user: User }>('/auth/login', { body: { email, password } });
    await resetForSession();
    rememberUser(r.user);
    return r.user;
  }, [rememberUser, resetForSession]);

  const loginMpin = useCallback(async (phone: string, mpin: string) => {
    const r = await api<{ user: User }>('/auth/login-mpin', { body: { phone, mpin } });
    await resetForSession();
    rememberUser(r.user);
    return r.user;
  }, [rememberUser, resetForSession]);

  const register = useCallback(async (data: { name: string; email: string; phone?: string; password: string }) => {
    const r = await api<{ user: User }>('/auth/register', { body: data });
    await resetForSession();
    rememberUser(r.user);
    return r.user;
  }, [rememberUser, resetForSession]);

  const requestPhoneOtp = useCallback(async (phone: string, purpose: OtpPurpose) => {
    await api('/auth/otp/request', { body: { phone, purpose } });
  }, []);

  const registerPhone = useCallback(async (data: { name: string; phone: string; otp: string; mpin: string }) => {
    const r = await api<{ user: User }>('/auth/register-phone', { body: data });
    await resetForSession();
    rememberUser(r.user);
    return r.user;
  }, [rememberUser, resetForSession]);

  const resetMpin = useCallback(async (data: { phone: string; otp: string; mpin: string }) => {
    await api('/auth/mpin/reset', { body: data });
  }, []);

  const logout = useCallback(async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
    // Keep the ['me'] cache entry (AuthProvider observes it) and drop everything else.
    qc.removeQueries({ predicate: (q) => q.queryKey[0] !== ME_KEY[0] });
    qc.setQueryData(ME_KEY, null);
    setCachedUserState(null);
    setApiUserId(null);
    setForceMpinLogin(Boolean(rememberedAccount));
    void setCachedUser(null).catch(() => undefined);
  }, [qc, rememberedAccount]);

  const updateUser = useCallback((user: User) => {
    setCachedUserState(user);
    setApiUserId(user.id);
    qc.setQueryData<MeResponse | null>(ME_KEY, (current) => current ? { ...current, user } : current);
    void setCachedUser(user).catch(() => undefined);
    rememberUser(user);
  }, [qc, rememberUser]);

  const resolvedUser = forceMpinLogin ? null : me.data === undefined ? cachedUser : me.data?.user ?? null;
  const value: AuthCtx = {
    user: resolvedUser,
    unread: me.data?.unreadNotifications ?? 0,
    loading: !cacheLoaded || !startupReady || (!forceMpinLogin && me.isPending && !cachedUser),
    onlineAuthenticated: !forceMpinLogin && !!me.data?.user && !me.isError,
    rememberedAccount,
    login,
    loginMpin,
    register,
    requestPhoneOtp,
    registerPhone,
    resetMpin,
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
