'use client';

import { t, type SupportedLocale } from '../../i18n';

export type ResolvedPriceView = {
  currency: string;
  amountCents: number;
  billingPeriod: string;
  region: string;
  formatted: string;
  billingPeriodLabel: string;
};

export type QuotaLimitsView = {
  maxEndpoints: number;
  maxDestinations: number;
  maxEventsPerMonth: number;
  maxPayloadBytes: number;
  retentionDays: number;
  rateLimitRps: number;
};

export type DbaasLimitsView = {
  maxDbInstances: number;
  maxDbStorageGb: number;
  maxDbMemoryMb: number;
  allowedDbEngines: string[];
  backupRetentionDays: number;
};

export type PlanItemView = {
  id: number;
  code: string;
  name: string;
  description: string | null;
  quotaLimits: QuotaLimitsView;
  dbaasLimits?: DbaasLimitsView;
  price: ResolvedPriceView | null;
};

export type TenantPlanView = {
  tenantId: number;
  locale: string;
  timezone: string;
  status: string;
  statusLabel: string;
  createdAtLocal: string | null;
  plan: PlanItemView | null;
  subscription?: {
    billingStatus: string;
    billingStatusLabel: string;
    billingProviderRef: string | null;
  } | null;
  effectiveQuotaLimits: QuotaLimitsView;
  effectiveDbaasLimits?: DbaasLimitsView;
  usage: {
    endpoints: number;
    destinations: number;
    monthlyEvents: number;
  };
};

type Props = {
  locale: SupportedLocale;
  tenantPlan: TenantPlanView | null;
  plans: PlanItemView[];
  loading: boolean;
  onSwitchPlan: (planCode: string) => void;
};

export function PlansPanel({ locale, tenantPlan, plans, loading, onSwitchPlan }: Props) {
  if (!tenantPlan) return null;

  const q = tenantPlan.effectiveQuotaLimits;
  const d = tenantPlan.effectiveDbaasLimits;
  const u = tenantPlan.usage;

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">{t('currentPlanTitle', locale)}</h2>
          <div className="flex flex-wrap gap-2">
            {tenantPlan.subscription && (
              <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-medium text-blue-800 dark:bg-blue-950 dark:text-blue-300">
                {t('billingStatusLabel', locale)}: {tenantPlan.subscription.billingStatusLabel}
              </span>
            )}
            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
              {tenantPlan.statusLabel}
            </span>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
            <div className="text-xs text-zinc-500">{t('plan', locale)}</div>
            <div className="mt-1 font-semibold">{tenantPlan.plan?.name ?? tenantPlan.plan?.code ?? '-'}</div>
          </div>
          <div className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
            <div className="text-xs text-zinc-500">{t('endpointsUsage', locale)}</div>
            <div className="mt-1 font-semibold">
              {u.endpoints} / {q.maxEndpoints}
            </div>
          </div>
          <div className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
            <div className="text-xs text-zinc-500">{t('destinationsUsage', locale)}</div>
            <div className="mt-1 font-semibold">
              {u.destinations} / {q.maxDestinations}
            </div>
          </div>
          <div className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
            <div className="text-xs text-zinc-500">{t('monthlyEventsUsage', locale)}</div>
            <div className="mt-1 font-semibold">
              {u.monthlyEvents} / {q.maxEventsPerMonth}
            </div>
          </div>
          <div className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
            <div className="text-xs text-zinc-500">{t('maxPayloadLabel', locale)}</div>
            <div className="mt-1 font-semibold">{q.maxPayloadBytes}</div>
          </div>
          <div className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
            <div className="text-xs text-zinc-500">{t('rpsLimitLabel', locale)}</div>
            <div className="mt-1 font-semibold">{q.rateLimitRps}</div>
          </div>
        </div>

        {d && (
          <div className="mt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              {t('dbaasQuotasTitle', locale)}
            </h3>
            <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              <div className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
                <div className="text-xs text-zinc-500">{t('dbInstancesLabel', locale)}</div>
                <div className="mt-1 font-semibold">{d.maxDbInstances}</div>
              </div>
              <div className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
                <div className="text-xs text-zinc-500">{t('dbStorageLabel', locale)}</div>
                <div className="mt-1 font-semibold">{d.maxDbStorageGb}</div>
              </div>
              <div className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
                <div className="text-xs text-zinc-500">{t('dbMemoryLabel', locale)}</div>
                <div className="mt-1 font-semibold">{d.maxDbMemoryMb}</div>
              </div>
              <div className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
                <div className="text-xs text-zinc-500">{t('backupRetentionLabel', locale)}</div>
                <div className="mt-1 font-semibold">{d.backupRetentionDays}</div>
              </div>
              <div className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
                <div className="text-xs text-zinc-500">{t('dbEnginesLabel', locale)}</div>
                <div className="mt-1 font-mono text-xs">{d.allowedDbEngines.join(', ')}</div>
              </div>
            </div>
          </div>
        )}
      </section>

      <section className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <h2 className="text-base font-semibold">{t('paidPlansTitle', locale)}</h2>
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          {plans.map((plan) => {
            const isCurrent = tenantPlan.plan?.id === plan.id;
            return (
              <div
                key={plan.id}
                className="flex flex-col justify-between rounded-xl border border-zinc-200 p-4 dark:border-zinc-800"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-semibold">{plan.name}</h3>
                    {isCurrent && (
                      <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-800 dark:bg-blue-950 dark:text-blue-300">
                        {t('activePlanBadge', locale)}
                      </span>
                    )}
                  </div>
                  {plan.description && (
                    <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">{plan.description}</p>
                  )}
                  {plan.price && (
                    <div className="mt-3 text-lg font-bold">
                      {plan.price.formatted}{' '}
                      <span className="text-xs font-normal text-zinc-500">
                        {plan.price.billingPeriodLabel} ({plan.price.region})
                      </span>
                    </div>
                  )}
                  <div className="mt-3 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                    {t('webhookQuotasTitle', locale)}
                  </div>
                  <dl className="mt-1 space-y-1 text-xs text-zinc-600 dark:text-zinc-400">
                    <div className="flex justify-between">
                      <dt>{t('endpointsUsage', locale)}</dt>
                      <dd>{plan.quotaLimits.maxEndpoints}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt>{t('destinationsUsage', locale)}</dt>
                      <dd>{plan.quotaLimits.maxDestinations}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt>{t('monthlyEventsUsage', locale)}</dt>
                      <dd>{plan.quotaLimits.maxEventsPerMonth}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt>{t('retentionLabel', locale)}</dt>
                      <dd>{plan.quotaLimits.retentionDays}</dd>
                    </div>
                  </dl>

                  {plan.dbaasLimits && (
                    <>
                      <div className="mt-3 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                        {t('dbaasQuotasTitle', locale)}
                      </div>
                      <dl className="mt-1 space-y-1 text-xs text-zinc-600 dark:text-zinc-400">
                        <div className="flex justify-between">
                          <dt>{t('dbInstancesLabel', locale)}</dt>
                          <dd>{plan.dbaasLimits.maxDbInstances}</dd>
                        </div>
                        <div className="flex justify-between">
                          <dt>{t('dbStorageLabel', locale)}</dt>
                          <dd>{plan.dbaasLimits.maxDbStorageGb}</dd>
                        </div>
                        <div className="flex justify-between">
                          <dt>{t('dbMemoryLabel', locale)}</dt>
                          <dd>{plan.dbaasLimits.maxDbMemoryMb}</dd>
                        </div>
                        <div className="flex justify-between">
                          <dt>{t('backupRetentionLabel', locale)}</dt>
                          <dd>{plan.dbaasLimits.backupRetentionDays}</dd>
                        </div>
                      </dl>
                    </>
                  )}
                </div>

                <button
                  type="button"
                  disabled={isCurrent || loading}
                  onClick={() => onSwitchPlan(plan.code)}
                  className="mt-4 w-full rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-700 disabled:opacity-40 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
                >
                  {t('upgradePlanBtn', locale)}
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
