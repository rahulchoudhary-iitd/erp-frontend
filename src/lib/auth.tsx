import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, tokens } from './api';
import { disablePush } from './push';
import { setLocaleDefaults } from './format';
import { applyBrand } from './theme';

export interface NavItem { key: string; label: string; path: string; icon: string; section?: string; module?: string }
export interface Bootstrap {
  kind: 'superadmin' | 'user';
  user: { id: string; name: string; email: string; designation?: string; departmentId?: string | null; managerId?: string | null; manager?: { id: string; name: string; designation?: string | null; email?: string; active?: boolean } | null; role?: { id: string; name: string; isSystem: boolean } | null };
  enterprise?: { id: string; name: string; slug: string; branding: { logoUrl?: string; primaryColor?: string }; settings: { timezone: string; currency: string; locale: string; defaultTaxPercent: number; standardHoursPerDay: number } };
  permissions: string[];
  modules: Array<{ key: string; name: string }>;
  nav: NavItem[];
  /** WebSocket address for live chat and notifications; null = the app polls */
  realtime?: { url: string } | null;
}

interface AuthCtx {
  loading: boolean;
  me: Bootstrap | null;
  isSuper: boolean;
  can: (...perms: string[]) => boolean;
  hasModule: (key: string) => boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<unknown>;
}
const Ctx = createContext<AuthCtx>(null as unknown as AuthCtx);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [hasToken, setHasToken] = useState(() => !!tokens.get());

  const q = useQuery({
    queryKey: ['bootstrap'],
    queryFn: () => api.get<Bootstrap>('/me/bootstrap'),
    enabled: hasToken,
    staleTime: 60_000,
    retry: false,
  });

  const expired = useCallback(() => { setHasToken(false); qc.clear(); }, [qc]);
  useEffect(() => { window.addEventListener('auth:expired', expired); return () => window.removeEventListener('auth:expired', expired); }, [expired]);
  useEffect(() => { if (q.isError && (q.error as any)?.status === 401) expired(); }, [q.isError, q.error, expired]);

  const me = hasToken ? q.data ?? null : null;
  useEffect(() => {
    setLocaleDefaults(me?.enterprise?.settings.currency, me?.enterprise?.settings.locale);
    applyBrand(me?.enterprise?.branding.primaryColor);
  }, [me]);

  const value = useMemo<AuthCtx>(() => {
    const perms = new Set(me?.permissions ?? []);
    const mods = new Set(me?.modules.map((m) => m.key) ?? []);
    return {
      loading: hasToken && q.isLoading,
      me,
      isSuper: me?.kind === 'superadmin',
      can: (...p) => p.length === 0 || p.some((x) => perms.has(x)),
      hasModule: (k) => mods.has(k),
      async login(email, password) {
        const t = await api.pub('POST', '/auth/login', { email, password });
        tokens.set(t);
        setHasToken(true);
        await qc.invalidateQueries({ queryKey: ['bootstrap'] });
      },
      async logout() {
        // the next person on this browser must not get this person's notifications
        await disablePush().catch(() => undefined);
        const t = tokens.get();
        tokens.set(null);
        setHasToken(false);
        qc.clear();
        if (t) api.pub('POST', '/auth/logout', { refreshToken: t.refreshToken }).catch(() => undefined);
      },
      refresh: () => qc.invalidateQueries({ queryKey: ['bootstrap'] }),
    };
  }, [me, hasToken, q.isLoading, qc]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
