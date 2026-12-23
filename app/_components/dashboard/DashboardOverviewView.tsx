'use client';

import type { EventView, TenantPlanSummary } from '../phase1/types';

type Props = {
  title: string;
  refreshLabel: string;
  loadingText: string;
  healthLabel: string;
  healthValue: string;
  isHealthy: boolean;
  deliveryRateLabel: string;
  deliveryRateText: string;
  dlqCountLabel: string;
  dlqCount: number;
  quotaTitle: string;
  endpointsLabel: string;
  destinationsLabel: string;
  monthlyEventsLabel: string;
  endpointsPercent: number;
  destinationsPercent: number;
  eventsPercent: number;
  recentEventsTitle: string;
  colId: string;
  colType: string;
  colStatus: string;
  colCreated: string;
  emptyList: string;
  loading: boolean;
  errorMsg: string | null;
  tenantPlan: TenantPlanSummary | null;
  recentEvents: EventView[];
  onRefresh: () => void;
};

export function DashboardOverviewView({
  title,
  refreshLabel,
  loadingText,
  healthLabel,
  healthValue,
  isHealthy,
  deliveryRateLabel,
  deliveryRateText,
  dlqCountLabel,
  dlqCount,
  quotaTitle,
  endpointsLabel,
  destinationsLabel,
  monthlyEventsLabel,
  endpointsPercent,
  destinationsPercent,
  eventsPercent,
  recentEventsTitle,
  colId,
  colType,
  colStatus,
  colCreated,
  emptyList,
  loading,
  errorMsg,
  tenantPlan,
  recentEvents,
  onRefresh,
}: Props) {
  return (
    <div id="dash-overview-root" className="space-y-6">
      <div id="dash-overview-header" className="flex flex-wrap items-center justify-between gap-3">
        <h1 id="dash-overview-title" className="text-xl font-semibold text-zinc-900 dark:text-zinc-100">
          {title}
        </h1>
        <button
          id="dash-overview-refresh-btn"
          type="button"
          disabled={loading}
          onClick={onRefresh}
          className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          {loading ? loadingText : refreshLabel}
        </button>
      </div>

      {errorMsg && (
        <div
          id="dash-overview-error"
          className="rounded-lg border border-red-300 bg-red-50 px-4 py-2.5 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
        >
          {errorMsg}
        </div>
      )}

      <section id="dash-kpi-grid" className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div
          id="dash-kpi-health"
          className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
        >
          <p id="dash-kpi-health-label" className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            {healthLabel}
          </p>
          <p
            id="dash-kpi-health-value"
            className={`mt-2 text-2xl font-semibold ${
              isHealthy ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
            }`}
          >
            {healthValue}
          </p>
        </div>

        <div
          id="dash-kpi-delivery-rate"
          className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
        >
          <p id="dash-kpi-rate-label" className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            {deliveryRateLabel}
          </p>
          <p id="dash-kpi-rate-value" dir="ltr" className="mt-2 font-mono text-2xl font-semibold">
            {deliveryRateText}
          </p>
        </div>

        <div
          id="dash-kpi-dlq"
          className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
        >
          <p id="dash-kpi-dlq-label" className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            {dlqCountLabel}
          </p>
          <p id="dash-kpi-dlq-value" dir="ltr" className="mt-2 font-mono text-2xl font-semibold">
            {dlqCount}
          </p>
        </div>
      </section>

      {tenantPlan && (
        <section
          id="dash-quota-section"
          className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
        >
          <h2 id="dash-quota-title" className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            {quotaTitle}
          </h2>
          <div id="dash-quota-grid" className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
            <div id="dash-quota-endpoints">
              <div id="dash-quota-endpoints-meta" className="flex justify-between text-xs">
                <span id="dash-quota-endpoints-label" className="text-zinc-600 dark:text-zinc-400">
                  {endpointsLabel}
                </span>
                <span id="dash-quota-endpoints-val" dir="ltr" className="font-mono">
                  {tenantPlan.usage.endpoints} / {tenantPlan.effectiveQuotaLimits.maxEndpoints}
                </span>
              </div>
              <div
                id="dash-quota-endpoints-track"
                className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800"
              >
                <div
                  id="dash-quota-endpoints-bar"
                  className="h-full rounded-full bg-blue-600"
                  style={{ width: `${endpointsPercent}%` }}
                />
              </div>
            </div>

            <div id="dash-quota-destinations">
              <div id="dash-quota-destinations-meta" className="flex justify-between text-xs">
                <span id="dash-quota-destinations-label" className="text-zinc-600 dark:text-zinc-400">
                  {destinationsLabel}
                </span>
                <span id="dash-quota-destinations-val" dir="ltr" className="font-mono">
                  {tenantPlan.usage.destinations} / {tenantPlan.effectiveQuotaLimits.maxDestinations}
                </span>
              </div>
              <div
                id="dash-quota-destinations-track"
                className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800"
              >
                <div
                  id="dash-quota-destinations-bar"
                  className="h-full rounded-full bg-indigo-600"
                  style={{ width: `${destinationsPercent}%` }}
                />
              </div>
            </div>

            <div id="dash-quota-events">
              <div id="dash-quota-events-meta" className="flex justify-between text-xs">
                <span id="dash-quota-events-label" className="text-zinc-600 dark:text-zinc-400">
                  {monthlyEventsLabel}
                </span>
                <span id="dash-quota-events-val" dir="ltr" className="font-mono">
                  {tenantPlan.usage.monthlyEvents} / {tenantPlan.effectiveQuotaLimits.maxEventsPerMonth}
                </span>
              </div>
              <div
                id="dash-quota-events-track"
                className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800"
              >
                <div
                  id="dash-quota-events-bar"
                  className="h-full rounded-full bg-emerald-600"
                  style={{ width: `${eventsPercent}%` }}
                />
              </div>
            </div>
          </div>
        </section>
      )}

      <section
        id="dash-recent-events-section"
        className="overflow-x-auto rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
      >
        <div id="dash-recent-events-header" className="border-b border-zinc-200 p-4 dark:border-zinc-800">
          <h2 id="dash-recent-events-title" className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            {recentEventsTitle}
          </h2>
        </div>
        <table id="dash-recent-events-table" className="w-full text-start text-sm">
          <thead
            id="dash-recent-events-thead"
            className="border-b border-zinc-200 text-xs text-zinc-500 dark:border-zinc-800"
          >
            <tr id="dash-recent-events-head-row">
              <th id="dash-recent-th-id" className="p-3 text-start">{colId}</th>
              <th id="dash-recent-th-type" className="p-3 text-start">{colType}</th>
              <th id="dash-recent-th-status" className="p-3 text-start">{colStatus}</th>
              <th id="dash-recent-th-created" className="p-3 text-start">{colCreated}</th>
            </tr>
          </thead>
          <tbody id="dash-recent-events-tbody" className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {recentEvents.length === 0 ? (
              <tr id="dash-recent-empty-row">
                <td id="dash-recent-empty-cell" colSpan={4} className="p-4 text-center text-zinc-500">
                  {emptyList}
                </td>
              </tr>
            ) : (
              recentEvents.map((ev) => (
                <tr id={`dash-recent-row-${ev.id}`} key={ev.id}>
                  <td id={`dash-recent-id-${ev.id}`} dir="ltr" className="p-3 font-mono text-xs">
                    {ev.id.slice(0, 12)}
                  </td>
                  <td id={`dash-recent-type-${ev.id}`} dir="ltr" className="p-3 font-mono text-xs">
                    {ev.type ?? '-'}
                  </td>
                  <td id={`dash-recent-status-${ev.id}`} className="p-3 text-xs">
                    {ev.statusLabel ?? ev.status}
                  </td>
                  <td id={`dash-recent-created-${ev.id}`} className="p-3 text-xs text-zinc-500">
                    {ev.createdAtLocal ?? ev.createdAt}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
