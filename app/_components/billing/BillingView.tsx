'use client';

import type { PlanItemView, TenantPlanSummary } from '../phase1/types';

type Props = {
  labels: Record<string, string>;
  regions: string[];
  region: string;
  loading: boolean;
  errorMsg: string | null;
  noticeMsg: string | null;
  tenantPlan: TenantPlanSummary | null;
  plans: PlanItemView[];
  endpointsPercent: number;
  destinationsPercent: number;
  eventsPercent: number;
  onRegionChange: (region: string) => void;
  onSwitchPlan: (planCode: string) => void;
};

export function BillingView({
  labels,
  regions,
  region,
  loading,
  errorMsg,
  noticeMsg,
  tenantPlan,
  plans,
  endpointsPercent,
  destinationsPercent,
  eventsPercent,
  onRegionChange,
  onSwitchPlan,
}: Props) {
  return (
    <div id="billing-root" className="space-y-6">
      <div id="billing-header" className="flex flex-wrap items-center justify-between gap-3">
        <h1 id="billing-title" className="text-xl font-semibold text-zinc-900 dark:text-zinc-100">
          {labels.navBilling}
        </h1>
        <div id="billing-region-wrap" className="flex items-center gap-2">
          <label
            id="billing-region-label"
            htmlFor="billing-region-select"
            className="text-xs font-medium text-zinc-500 dark:text-zinc-400"
          >
            {labels.regionLabel}
          </label>
          <select
            id="billing-region-select"
            dir="ltr"
            value={region}
            onChange={(e) => onRegionChange(e.target.value)}
            className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-zinc-700 dark:bg-zinc-950"
          >
            {regions.map((r) => (
              <option id={`billing-region-opt-${r}`} key={r} value={r}>{r}</option>
            ))}
          </select>
        </div>
      </div>

      {errorMsg && (
        <div
          id="billing-error-banner"
          className="rounded-lg border border-red-300 bg-red-50 px-4 py-2.5 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
        >
          {errorMsg}
        </div>
      )}

      {noticeMsg && (
        <div
          id="billing-notice-banner"
          className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200"
        >
          {noticeMsg}
        </div>
      )}

      {tenantPlan && (
        <section
          id="billing-current-card"
          className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
        >
          <div id="billing-current-header" className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="billing-current-title" className="text-base font-semibold">
              {labels.currentPlanTitle}
            </h2>
            <div id="billing-current-badges" className="flex flex-wrap gap-2">
              {tenantPlan.subscription && (
                <span
                  id="billing-sub-status-badge"
                  className="rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-medium text-blue-800 dark:bg-blue-950 dark:text-blue-300"
                >
                  {labels.billingStatusLabel}: {tenantPlan.subscription.billingStatusLabel}
                </span>
              )}
              <span
                id="billing-tenant-status-badge"
                className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
              >
                {tenantPlan.statusLabel}
              </span>
            </div>
          </div>

          <div id="billing-quota-bars" className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
            <div id="billing-quota-ep">
              <div id="billing-quota-ep-meta" className="flex justify-between text-xs">
                <span id="billing-quota-ep-label" className="text-zinc-500">{labels.endpointsUsage}</span>
                <span id="billing-quota-ep-val" dir="ltr" className="font-mono">
                  {tenantPlan.usage.endpoints} / {tenantPlan.effectiveQuotaLimits.maxEndpoints}
                </span>
              </div>
              <div id="billing-quota-ep-track" className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                <div
                  id="billing-quota-ep-fill"
                  className="h-full rounded-full bg-blue-600"
                  style={{ width: `${endpointsPercent}%` }}
                />
              </div>
            </div>

            <div id="billing-quota-dest">
              <div id="billing-quota-dest-meta" className="flex justify-between text-xs">
                <span id="billing-quota-dest-label" className="text-zinc-500">{labels.destinationsUsage}</span>
                <span id="billing-quota-dest-val" dir="ltr" className="font-mono">
                  {tenantPlan.usage.destinations} / {tenantPlan.effectiveQuotaLimits.maxDestinations}
                </span>
              </div>
              <div id="billing-quota-dest-track" className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                <div
                  id="billing-quota-dest-fill"
                  className="h-full rounded-full bg-indigo-600"
                  style={{ width: `${destinationsPercent}%` }}
                />
              </div>
            </div>

            <div id="billing-quota-events">
              <div id="billing-quota-events-meta" className="flex justify-between text-xs">
                <span id="billing-quota-events-label" className="text-zinc-500">{labels.monthlyEventsUsage}</span>
                <span id="billing-quota-events-val" dir="ltr" className="font-mono">
                  {tenantPlan.usage.monthlyEvents} / {tenantPlan.effectiveQuotaLimits.maxEventsPerMonth}
                </span>
              </div>
              <div id="billing-quota-events-track" className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                <div
                  id="billing-quota-events-fill"
                  className="h-full rounded-full bg-emerald-600"
                  style={{ width: `${eventsPercent}%` }}
                />
              </div>
            </div>
          </div>
        </section>
      )}

      <section
        id="billing-plans-section"
        className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
      >
        <h2 id="billing-plans-title" className="text-base font-semibold">
          {labels.paidPlansTitle}
        </h2>
        <div id="billing-plans-grid" className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {plans.map((plan) => {
            const isCurrent = tenantPlan?.plan?.id === plan.id;
            return (
              <div
                id={`billing-plan-card-${plan.code}`}
                key={plan.id}
                className="flex flex-col justify-between rounded-xl border border-zinc-200 p-4 dark:border-zinc-800"
              >
                <div id={`billing-plan-body-${plan.code}`}>
                  <div id={`billing-plan-head-${plan.code}`} className="flex items-center justify-between gap-2">
                    <h3 id={`billing-plan-name-${plan.code}`} className="font-semibold">{plan.name}</h3>
                    {isCurrent && (
                      <span
                        id={`billing-plan-current-${plan.code}`}
                        className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-800 dark:bg-blue-950 dark:text-blue-300"
                      >
                        {labels.activePlanBadge}
                      </span>
                    )}
                  </div>
                  {plan.description && (
                    <p id={`billing-plan-desc-${plan.code}`} className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                      {plan.description}
                    </p>
                  )}
                  {plan.price && (
                    <div id={`billing-plan-price-${plan.code}`} className="mt-3 text-lg font-bold">
                      <span id={`billing-plan-amount-${plan.code}`} dir="ltr" className="font-mono">
                        {plan.price.formatted}
                      </span>
                      <span id={`billing-plan-period-${plan.code}`} className="ms-1 text-xs font-normal text-zinc-500">
                        {plan.price.billingPeriodLabel} ({plan.price.region})
                      </span>
                    </div>
                  )}
                  <dl id={`billing-plan-dl-${plan.code}`} className="mt-3 space-y-1 text-xs text-zinc-600 dark:text-zinc-400">
                    <div id={`billing-plan-ep-${plan.code}`} className="flex justify-between">
                      <dt id={`billing-plan-ep-dt-${plan.code}`}>{labels.endpointsUsage}</dt>
                      <dd id={`billing-plan-ep-dd-${plan.code}`} dir="ltr" className="font-mono">{plan.quotaLimits.maxEndpoints}</dd>
                    </div>
                    <div id={`billing-plan-dest-${plan.code}`} className="flex justify-between">
                      <dt id={`billing-plan-dest-dt-${plan.code}`}>{labels.destinationsUsage}</dt>
                      <dd id={`billing-plan-dest-dd-${plan.code}`} dir="ltr" className="font-mono">{plan.quotaLimits.maxDestinations}</dd>
                    </div>
                    <div id={`billing-plan-ev-${plan.code}`} className="flex justify-between">
                      <dt id={`billing-plan-ev-dt-${plan.code}`}>{labels.monthlyEventsUsage}</dt>
                      <dd id={`billing-plan-ev-dd-${plan.code}`} dir="ltr" className="font-mono">{plan.quotaLimits.maxEventsPerMonth}</dd>
                    </div>
                    <div id={`billing-plan-ret-${plan.code}`} className="flex justify-between">
                      <dt id={`billing-plan-ret-dt-${plan.code}`}>{labels.retentionLabel}</dt>
                      <dd id={`billing-plan-ret-dd-${plan.code}`} dir="ltr" className="font-mono">{plan.quotaLimits.retentionDays}</dd>
                    </div>
                  </dl>
                </div>

                <button
                  id={`billing-plan-btn-${plan.code}`}
                  type="button"
                  disabled={isCurrent || loading}
                  onClick={() => onSwitchPlan(plan.code)}
                  className="mt-4 w-full rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-700 disabled:opacity-40 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
                >
                  {labels.upgradePlanBtn}
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
