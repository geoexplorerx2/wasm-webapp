'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useMemo, type ReactNode } from 'react';
import { getLocaleDir, resolveSupportedLocale, t } from '../../../i18n';
import type { LocaleOptionView, NavItemView } from '../phase1/types';
import { useWorkspace } from '../phase1/WorkspaceContext';
import { DashboardShellView } from './DashboardShellView';

const NAV_DEFS = [
  { id: 'dashboard', href: '/dashboard', labelKey: 'navDashboard' },
  { id: 'endpoints', href: '/endpoints', labelKey: 'navEndpoints' },
  { id: 'destinations', href: '/destinations', labelKey: 'navDestinations' },
  { id: 'subscriptions', href: '/subscriptions', labelKey: 'navSubscriptions' },
  { id: 'events', href: '/events', labelKey: 'navEvents' },
  { id: 'dead-letters', href: '/dead-letters', labelKey: 'navDeadLetters' },
  { id: 'billing', href: '/settings/billing', labelKey: 'navBilling' },
] as const;

export function DashboardShellMain({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    locale,
    user,
    tenant,
    tenants,
    tenantPlan,
    authChecked,
    isAuthenticated,
    setLocale,
    logout,
    selectTenant,
  } = useWorkspace();

  const navItems = useMemo<NavItemView[]>(
    () =>
      NAV_DEFS.map((def) => ({
        id: def.id,
        href: def.href,
        label: t(def.labelKey, locale),
        active: pathname === def.href || pathname.startsWith(`${def.href}/`),
      })),
    [locale, pathname],
  );

  const localeOptions = useMemo<LocaleOptionView[]>(
    () => [
      { code: 'en_US', label: t('localeEn', locale) },
      { code: 'fa_IR', label: t('localeFa', locale) },
      { code: 'ar_SA', label: t('localeAr', locale) },
      { code: 'tr_TR', label: t('localeTr', locale) },
    ],
    [locale],
  );

  const eventsUsed = tenantPlan?.usage.monthlyEvents ?? 0;
  const eventsLimit = tenantPlan?.effectiveQuotaLimits.maxEventsPerMonth ?? 0;
  const quotaPercent =
    eventsLimit > 0 ? Math.min(100, Math.round((eventsUsed / eventsLimit) * 100)) : 0;
  const planName = tenantPlan?.plan?.name ?? tenantPlan?.plan?.code ?? '—';
  const planStatusLabel =
    tenantPlan?.subscription?.billingStatusLabel ?? tenantPlan?.statusLabel ?? '—';
  const quotaText = `${eventsUsed} / ${eventsLimit}`;

  const handleLogout = () => {
    void logout().then(() => {
      router.push('/login');
    });
  };

  return (
    <DashboardShellView
      dir={getLocaleDir(locale)}
      authChecked={authChecked}
      isAuthenticated={isAuthenticated}
      loadingText={t('loadingText', locale)}
      unauthenticatedTitle={t('unauthenticatedTitle', locale)}
      unauthenticatedSubtitle={t('unauthenticatedSubtitle', locale)}
      signInLabel={t('signInBtn', locale)}
      registerLabel={t('registerBtn', locale)}
      sidebar={{
        platformTitle: t('platformTitle', locale),
        navItems,
        planName,
        planStatusLabel,
        eventsUsed,
        eventsLimit,
        quotaPercent,
        quotaUsageTitle: t('quotaUsageTitle', locale),
        swaggerLabel: t('swaggerLink', locale),
        tenantPlan,
      }}
      topbar={{
        tenantLabel: t('tenantSwitcherLabel', locale),
        languageLabel: t('languageLabel', locale),
        planLabel: t('plan', locale),
        planName,
        quotaText,
        tenants,
        activeTenantId: tenant?.id ?? 0,
        locale,
        localeOptions,
        user,
        signInLabel: t('signInBtn', locale),
        logoutLabel: t('logoutBtn', locale),
        onTenantChange: selectTenant,
        onLocaleChange: (next) => void setLocale(resolveSupportedLocale(next)),
        onLogout: handleLogout,
      }}
    >
      {children}
    </DashboardShellView>
  );
}
