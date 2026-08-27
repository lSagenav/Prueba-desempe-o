import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { API_URL, apiFetch, onAccessTokenChanged, onSessionLost, refreshSession, setAccessToken } from '../api/client';
import type { AuthResponse, User } from '../types/api';

interface AuthValue {
  user: User | null;
  token: string | null;
  restoring: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  updateProfile: (profile: Pick<User, 'displayName' | 'jobTitle' | 'preferredLocale'>) => Promise<void>;
}
const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(true);
  const clear = useCallback(() => { setAccessToken(null); setToken(null); setUser(null); }, []);

  useEffect(() => onSessionLost(clear), [clear]);
  useEffect(() => onAccessTokenChanged(setToken), []);
  useEffect(() => {
    refreshSession().then((auth) => { setUser(auth.user); setToken(auth.accessToken); }).catch(clear).finally(() => setRestoring(false));
  }, [clear]);

  const login = useCallback(async (email: string, password: string) => {
    const response = await fetch(`${API_URL}/api/auth/login`, {
      method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }),
    });
    if (!response.ok) throw new Error('LOGIN_FAILED');
    const auth = await response.json() as AuthResponse;
    setAccessToken(auth.accessToken); setToken(auth.accessToken); setUser(auth.user);
  }, []);

  const logout = useCallback(async () => {
    try { await apiFetch<void>('/auth/logout', { method: 'POST' }, false); } finally { clear(); }
  }, [clear]);

  const updateProfile = useCallback(async (profile: Pick<User, 'displayName' | 'jobTitle' | 'preferredLocale'>) => {
    await apiFetch<User>('/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(profile),
    });
    const auth = await refreshSession();
    setUser(auth.user);
    setToken(auth.accessToken);
  }, []);

  const value = useMemo(
    () => ({ user, token, restoring, login, logout, updateProfile }),
    [user, token, restoring, login, logout, updateProfile],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
