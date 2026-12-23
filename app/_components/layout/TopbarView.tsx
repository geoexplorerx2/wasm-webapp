'use client';

import Link from 'next/link';
import type { LocaleOptionView, SessionUserSummary, TenantSummary } from '../phase1/types';

export type TopbarViewProps = {
  tenantLabel: string;
  languageLabel: string;
  planLabel: string;
  planName: string;
  quotaText: string;
  tenants: TenantSummary[];
  activeTenantId: number;
  locale: string;
  localeOptions: LocaleOptionView[];
  user: SessionUserSummary | null;
  signInLabel: string;
  logoutLabel: string;
  onTenantChange: (tenantId: number) => void;
  onLocaleChange: (locale: string) => void;
  onLogout: () => void;
};

export function TopbarView({
  tenantLabel,
  languageLabel,
  planLabel,
  planName,
  quotaText,
  tenants,
  activeTenantId,
  locale,
  localeOptions,
  user,
  signInLabel,
  logoutLabel,
  onTenantChange,
  onLocaleChange,
  onLogout,
}: TopbarViewProps) {
  return (
    <header
      id="dashboard-topbar"
      className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 bg-white px-4 py-3 sm:px-6 dark:border-zinc-800 dark:bg-zinc-900"
    >
      <div id="topbar-left-group" className="flex flex-wrap items-center gap-3">
        <div id="topbar-tenant-switcher-wrap" className="flex items-center gap-2">
          <label
            id="topbar-tenant-label"
            htmlFor="topbar-tenant-select"
            className="text-xs font-medium text-zinc-500 dark:text-zinc-400"
          >
            {tenantLabel}
          </label>
          <select
            id="topbar-tenant-select"
            value={activeTenantId}
            onChange={(e) => onTenantChange(Number(e.target.value))}
            className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          >
            {tenants.length === 0 ? (
              <option id="topbar-tenant-option-empty" value={0}>
                —
              </option>
            ) : (
              tenants.map((item) => (
                <option id={`topbar-tenant-option-${item.id}`} key={item.id} value={item.id}>
                  {item.name} (#{item.id})
                </option>
              ))
            )}
          </select>
        </div>

        <div
          id="topbar-plan-chip"
          className="flex items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs dark:border-zinc-800 dark:bg-zinc-950"
        >
          <span id="topbar-plan-chip-label" className="text-zinc-500 dark:text-zinc-400">
            {planLabel}:
          </span>
          <span id="topbar-plan-chip-name" className="font-semibold text-zinc-900 dark:text-zinc-100">
            {planName}
          </span>
          <span
            id="topbar-plan-chip-quota"
            dir="ltr"
            className="ms-1 font-mono text-[11px] text-zinc-600 dark:text-zinc-400"
          >
            {quotaText}
          </span>
        </div>
      </div>

      <div id="topbar-right-group" className="flex flex-wrap items-center gap-3">
        <div id="topbar-locale-wrap" className="flex items-center gap-2">
          <label
            id="topbar-locale-label"
            htmlFor="topbar-locale-select"
            className="text-xs font-medium text-zinc-500 dark:text-zinc-400"
          >
            {languageLabel}
          </label>
          <select
            id="topbar-locale-select"
            value={locale}
            onChange={(e) => onLocaleChange(e.target.value)}
            className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          >
            {localeOptions.map((opt) => (
              <option id={`topbar-locale-option-${opt.code}`} key={opt.code} value={opt.code}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {user ? (
          <div id="topbar-user-group" className="flex items-center gap-2">
            <span
              id="topbar-user-email"
              dir="ltr"
              className="hidden font-mono text-xs text-zinc-600 sm:inline dark:text-zinc-300"
            >
              {user.email}
            </span>
            <button
              id="topbar-logout-btn"
              type="button"
              onClick={onLogout}
              className="rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              {logoutLabel}
            </button>
          </div>
        ) : (
          <Link
            id="topbar-login-link"
            href="/login"
            className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
          >
            <span id="topbar-login-link-label">{signInLabel}</span>
          </Link>
        )}
      </div>
    </header>
  );
}
