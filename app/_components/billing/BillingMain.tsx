'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { localizeError, t } from '../../../i18n';
import { ApiClientError, apiRequest } from '../../_lib/api-client';
import type { PlanItemView } from '../phase1/types';
import { useWorkspace } from '../phase1/WorkspaceContext';
import { BillingView } from './BillingView';

const REGIONS = ['US', 'IR', 'TR', 'EU', 'GB'];

export function BillingMain() {
  const { locale, timezone, region, setRegion, tenantPlan, isAuthenticated, refreshWorkspace } =
    useWorkspace();
  const [plans, setPlans] = useState<PlanItemView[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const loadPlans = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiRequest<{ items: PlanItemView[] }>('/api/plans', {
        apiKey: '',
        locale,
        timezone,
        query: { region },
      });
      setPlans(res.items);
    } catch (err) {
      if (err instanceof ApiClientError) setErrorMsg(`${err.code}: ${err.message}`);
      else setErrorMsg(localizeError('INTERNAL', 'Internal server error', locale));
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, locale, region, timezone]);

  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    apiRequest<{ items: PlanItemView[] }>('/api/plans', {
      apiKey: '',
      locale,
      timezone,
      query: { region },
    })
      .then((res) => {
        if (cancelled) return;
        setErrorMsg(null);
        setPlans(res.items);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiClientError) setErrorMsg(`${err.code}: ${err.message}`);
        else setErrorMsg(localizeError('INTERNAL', 'Internal server error', locale));
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, locale, region, timezone]);

  const handleSwitchPlan = (planCode: string) => {
    setLoading(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    void apiRequest<{ pendingPlanChange?: boolean }>('/api/tenant/plan', {
      apiKey: '',
      locale,
      timezone,
      method: 'PATCH',
      body: { planCode, region },
    })
      .then(async (res) => {
        setNoticeMsg(
          res.pendingPlanChange ? t('pendingPlanChangeNotice', locale) : t('savedNotice', locale),
        );
        await Promise.all([refreshWorkspace(), loadPlans()]);
      })
      .catch((err: unknown) => {
        if (err instanceof ApiClientError) setErrorMsg(`${err.code}: ${err.message}`);
        else setErrorMsg(localizeError('INTERNAL', 'Internal server error', locale));
      })
      .finally(() => setLoading(false));
  };

  const pct = (used: number, max: number) => (max > 0 ? Math.min(100, Math.round((used / max) * 100)) : 0);
  const endpointsPercent = tenantPlan
    ? pct(tenantPlan.usage.endpoints, tenantPlan.effectiveQuotaLimits.maxEndpoints)
    : 0;
  const destinationsPercent = tenantPlan
    ? pct(tenantPlan.usage.destinations, tenantPlan.effectiveQuotaLimits.maxDestinations)
    : 0;
  const eventsPercent = tenantPlan
    ? pct(tenantPlan.usage.monthlyEvents, tenantPlan.effectiveQuotaLimits.maxEventsPerMonth)
    : 0;

  const labels = useMemo(
    () => ({
      navBilling: t('navBilling', locale),
      regionLabel: t('regionLabel', locale),
      currentPlanTitle: t('currentPlanTitle', locale),
      billingStatusLabel: t('billingStatusLabel', locale),
      endpointsUsage: t('endpointsUsage', locale),
      destinationsUsage: t('destinationsUsage', locale),
      monthlyEventsUsage: t('monthlyEventsUsage', locale),
      paidPlansTitle: t('paidPlansTitle', locale),
      activePlanBadge: t('activePlanBadge', locale),
      retentionLabel: t('retentionLabel', locale),
      upgradePlanBtn: t('upgradePlanBtn', locale),
    }),
    [locale],
  );

  return (
    <BillingView
      labels={labels}
      regions={REGIONS}
      region={region}
      loading={loading}
      errorMsg={errorMsg}
      noticeMsg={noticeMsg}
      tenantPlan={tenantPlan}
      plans={plans}
      endpointsPercent={endpointsPercent}
      destinationsPercent={destinationsPercent}
      eventsPercent={eventsPercent}
      onRegionChange={setRegion}
      onSwitchPlan={handleSwitchPlan}
    />
  );
}
