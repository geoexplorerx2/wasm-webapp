'use client';

import Link from 'next/link';
import type { NavItemView, TenantPlanSummary } from '../phase1/types';

export type SidebarViewProps = {
  platformTitle: string;
  navItems: NavItemView[];
  planName: string;
  planStatusLabel: string;
  eventsUsed: number;
  eventsLimit: number;
  quotaPercent: number;
  quotaUsageTitle: string;
  swaggerLabel: string;
  tenantPlan: TenantPlanSummary | null;
};

export function SidebarView({
  platformTitle,
  navItems,
  planName,
  planStatusLabel,
  eventsUsed,
  eventsLimit,
  quotaPercent,
  quotaUsageTitle,
  swaggerLabel,
  tenantPlan,
}: SidebarViewProps) {
  return (
    <aside
      id="dashboard-sidebar"
      className="flex w-full shrink-0 flex-col justify-between border-b border-zinc-200 bg-white p-4 lg:min-h-screen lg:w-64 lg:border-e lg:border-b-0 dark:border-zinc-800 dark:bg-zinc-900"
    >
      <div id="dashboard-sidebar-top" className="space-y-6">
        <div id="dashboard-sidebar-brand" className="flex items-center gap-2.5 px-2">
          <div
            id="dashboard-sidebar-logo"
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-900 text-xs font-bold text-white dark:bg-zinc-100 dark:text-zinc-900"
          >
            <span id="dashboard-sidebar-logo-text" dir="ltr" className="font-mono">
              WH
            </span>
          </div>
          <div id="dashboard-sidebar-brand-text" className="min-w-0">
            <p
              id="dashboard-sidebar-title"
              className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100"
            >
              {platformTitle}
            </p>
            <p
              id="dashboard-sidebar-plan-badge"
              className="truncate text-xs text-zinc-500 dark:text-zinc-400"
            >
              {planName}
            </p>
          </div>
        </div>

        <nav id="dashboard-sidebar-nav" className="space-y-1">
          {navItems.map((item) => (
            <Link
              key={item.id}
              id={`sidebar-link-${item.id}`}
              href={item.href}
              className={`block rounded-lg px-3 py-2 text-sm font-medium transition ${
                item.active
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800'
              }`}
            >
              <span id={`sidebar-link-label-${item.id}`}>{item.label}</span>
            </Link>
          ))}
        </nav>
      </div>

      <div id="dashboard-sidebar-footer" className="mt-6 space-y-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
        {tenantPlan && (
          <div
            id="sidebar-quota-card"
            className="rounded-lg border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-950"
          >
            <div id="sidebar-quota-header" className="flex items-center justify-between gap-2 text-xs">
              <span id="sidebar-quota-title" className="font-medium text-zinc-600 dark:text-zinc-400">
                {quotaUsageTitle}
              </span>
              <span
                id="sidebar-quota-status"
                className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
              >
                {planStatusLabel}
              </span>
            </div>
            <div
              id="sidebar-quota-values"
              dir="ltr"
              className="mt-2 font-mono text-xs text-zinc-800 dark:text-zinc-200"
            >
              {eventsUsed} / {eventsLimit}
            </div>
            <div
              id="sidebar-quota-track"
              className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800"
            >
              <div
                id="sidebar-quota-fill"
                className="h-full rounded-full bg-blue-600 transition-all"
                style={{ width: `${quotaPercent}%` }}
              />
            </div>
          </div>
        )}

        <a
          id="sidebar-openapi-link"
          href="/api/docs"
          target="_blank"
          rel="noreferrer"
          className="block rounded-lg border border-zinc-300 px-3 py-1.5 text-center text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          <span id="sidebar-openapi-link-label">{swaggerLabel}</span>
        </a>
      </div>
    </aside>
  );
}
