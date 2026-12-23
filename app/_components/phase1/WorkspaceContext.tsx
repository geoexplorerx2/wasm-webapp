'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  DEFAULT_LOCALE,
  DEFAULT_TIMEZONE,
  getLocaleDir,
  resolveSupportedLocale,
  toIntlLocale,
  type SupportedLocale,
} from '../../../i18n';
import { apiRequest } from '../../_lib/api-client';
import type { SessionUserSummary, TenantPlanSummary, TenantSummary } from './types';

type WorkspaceContextValue = {
  locale: SupportedLocale;
  timezone: string;
  region: string;
  user: SessionUserSummary | null;
  tenant: TenantSummary | null;
  tenants: TenantSummary[];
  tenantPlan: TenantPlanSummary | null;
  authChecked: boolean;
  isAuthenticated: boolean;
  setLocale: (next: SupportedLocale) => Promise<void>;
  setRegion: (next: string) => void;
  setTimezone: (next: string) => void;
  refreshWorkspace: () => Promise<void>;
  logout: () => Promise<void>;
  selectTenant: (tenantId: number) => void;
};

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<SupportedLocale>(DEFAULT_LOCALE);
  const [timezone, setTimezone] = useState<string>(DEFAULT_TIMEZONE);
  const [region, setRegion] = useState<string>('US');
  const [user, setUser] = useState<SessionUserSummary | null>(null);
  const [tenant, setTenant] = useState<TenantSummary | null>(null);
  const [tenantPlan, setTenantPlan] = useState<TenantPlanSummary | null>(null);
  const [authChecked, setAuthChecked] = useState<boolean>(false);

  // Sync dynamic lang and RTL/LTR dir onto the root <html> element.
  useEffect(() => {
    document.documentElement.lang = toIntlLocale(locale);
    document.documentElement.dir = getLocaleDir(locale);
  }, [locale]);

  const fetchPlan = useCallback(
    async (loc: SupportedLocale, tz: string, reg: string) => {
      try {
        const tp = await apiRequest<TenantPlanSummary>('/api/tenant/plan', {
          apiKey: '',
          locale: loc,
          timezone: tz,
          query: { region: reg },
        });
        setTenantPlan(tp);
      } catch {
        setTenantPlan(null);
      }
    },
    [],
  );

  const refreshWorkspace = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/me');
      if (!res.ok) {
        setUser(null);
        setTenant(null);
        setTenantPlan(null);
        return;
      }
      const data = (await res.json()) as {
        user: SessionUserSummary;
        tenant: TenantSummary | null;
      };
      setUser(data.user);
      setTenant(data.tenant);
      const nextLoc = data.tenant?.locale ? resolveSupportedLocale(data.tenant.locale) : locale;
      const nextTz = data.tenant?.timezone || timezone;
      setLocaleState(nextLoc);
      setTimezone(nextTz);
      await fetchPlan(nextLoc, nextTz, region);
    } catch {
      setUser(null);
      setTenant(null);
      setTenantPlan(null);
    } finally {
      setAuthChecked(true);
    }
  }, [fetchPlan, locale, region, timezone]);

  useEffect(() => {
    let active = true;
    fetch('/api/auth/me')
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as {
          user: SessionUserSummary;
          tenant: TenantSummary | null;
        };
      })
      .then(async (data) => {
        if (!active) return;
        if (!data?.user) {
          setUser(null);
          setTenant(null);
          setTenantPlan(null);
          return;
        }
        setUser(data.user);
        setTenant(data.tenant);
        const nextLoc = data.tenant?.locale ? resolveSupportedLocale(data.tenant.locale) : DEFAULT_LOCALE;
        const nextTz = data.tenant?.timezone || DEFAULT_TIMEZONE;
        setLocaleState(nextLoc);
        setTimezone(nextTz);
        await fetchPlan(nextLoc, nextTz, 'US');
      })
      .catch(() => {
        if (!active) return;
        setUser(null);
        setTenant(null);
        setTenantPlan(null);
      })
      .finally(() => {
        if (active) setAuthChecked(true);
      });
    return () => {
      active = false;
    };
  }, [fetchPlan]);

  const setLocale = useCallback(
    async (next: SupportedLocale) => {
      const resolved = resolveSupportedLocale(next);
      setLocaleState(resolved);
      if (user) {
        try {
          await apiRequest('/api/tenant/localization', {
            apiKey: '',
            locale: resolved,
            timezone,
            method: 'PATCH',
            body: { locale: resolved, timezone },
          });
          await fetchPlan(resolved, timezone, region);
        } catch {
          // Keep local UI switch even if persistence fails (e.g. read-only member role).
        }
      }
    },
    [fetchPlan, region, timezone, user],
  );

  const logout = useCallback(async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    setUser(null);
    setTenant(null);
    setTenantPlan(null);
  }, []);

  const selectTenant = useCallback(
    (tenantId: number) => {
      if (tenant && tenant.id === tenantId) {
        return;
      }
    },
    [tenant],
  );

  const tenants = useMemo(() => (tenant ? [tenant] : []), [tenant]);

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      locale,
      timezone,
      region,
      user,
      tenant,
      tenants,
      tenantPlan,
      authChecked,
      isAuthenticated: Boolean(user),
      setLocale,
      setRegion,
      setTimezone,
      refreshWorkspace,
      logout,
      selectTenant,
    }),
    [
      authChecked,
      locale,
      logout,
      refreshWorkspace,
      region,
      selectTenant,
      setLocale,
      tenant,
      tenantPlan,
      tenants,
      timezone,
      user,
    ],
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspace must be used inside WorkspaceProvider');
  }
  return ctx;
}
