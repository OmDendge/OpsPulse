import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { isAxiosError } from 'axios';
import { api, TOKEN_KEY, tokenStore } from '../services/api';
import type { Role, User } from '../types';
import { useToast } from './ToastContext';

interface Permissions { manageServices: boolean; runChecks: boolean; editIncidents: boolean; assignAny: boolean; viewAudit: boolean }
interface AuthState {
  user: User | null; loading: boolean; can: Permissions;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => void;
}
const Ctx = createContext<AuthState | null>(null);

// UI hints only: the backend enforces every one of these rules independently.
const permsFor = (role?: Role): Permissions => ({
  manageServices: role === 'admin',
  runChecks: role === 'admin' || role === 'engineer',
  editIncidents: role === 'admin' || role === 'engineer',
  assignAny: role === 'admin',
  viewAudit: role === 'admin'
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(() => !!tokenStore.get());
  const toast = useToast();

  useEffect(() => {
    if (!tokenStore.get()) return;
    api.me()
      .then((r) => setUser(r.user))
      // Only a rejected credential ends the session. A network blip or a 5xx must not silently log the user out.
      .catch((e) => { if (isAxiosError(e) && e.response?.status === 401) tokenStore.clear(); })
      .finally(() => setLoading(false));
  }, []);

  // Keep several tabs in sync: signing out in one signs out the others.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => { if (e.key === TOKEN_KEY && !e.newValue) setUser(null); };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const logout = useCallback(() => { tokenStore.clear(); setUser(null); }, []);

  useEffect(() => {
    const onExpired = () => { logout(); toast.info('Your session has expired. Please sign in again.'); };
    window.addEventListener('opspulse:unauthorized', onExpired);
    return () => window.removeEventListener('opspulse:unauthorized', onExpired);
  }, [logout, toast]);

  const login = useCallback(async (email: string, password: string) => {
    const r = await api.login({ email, password });
    tokenStore.set(r.token); setUser(r.user);
  }, []);
  const register = useCallback(async (name: string, email: string, password: string) => {
    const r = await api.register({ name, email, password });
    tokenStore.set(r.token); setUser(r.user);
  }, []);

  const value = useMemo(() => ({ user, loading, can: permsFor(user?.role), login, register, logout }), [user, loading, login, register, logout]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth must be used inside AuthProvider');
  return c;
}
