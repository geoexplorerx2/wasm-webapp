'use client';

import { useCallback, useEffect, useState } from 'react';
import { localizeError, t } from '../../../i18n';
import { ApiClientError, apiRequest } from '../../_lib/api-client';
import type { AttemptView, DeadLetterView, EventView } from '../phase1/types';
import { useWorkspace } from '../phase1/WorkspaceContext';
import { DashboardOverviewView } from './DashboardOverviewView';

export function DashboardOverviewMain() {
  const { locale, timezone, tenantPlan, isAuthenticated, refreshWorkspace } = useWorkspace();
  const [events, setEvents] = useState<EventView[]>([]);
  const [attempts, setAttempts] = useState<AttemptView[]>([]);
  const [deadLetters, setDeadLetters] = useState<DeadLetterView[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    setErrorMsg(null);
    const opts = { apiKey: '', locale, timezone };
    try {
      const [evRes, attRes, dlqRes] = await Promise.all([
        apiRequest<{ items: EventView[] }>('/api/events', { ...opts, query: { limit: 10 } }),
        apiRequest<{ items: AttemptView[] }>('/api/delivery-attempts', { ...opts, query: { limit: 50 } }),
        apiRequest<{ items: DeadLetterView[] }>('/api/dead-letters', {
          ...opts,
          query: { status: 'pending', limit: 100 },
        }),
      ]);
      setEvents(evRes.items);
      setAttempts(attRes.items);
      setDeadLetters(dlqRes.items);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorMsg(`${err.code}: ${err.message}`);
      } else {
        setErrorMsg(localizeError('INTERNAL', 'Internal server error', locale));
      }
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, locale, timezone]);

  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    const opts = { apiKey: '', locale, timezone };
    Promise.all([
      apiRequest<{ items: EventView[] }>('/api/events', { ...opts, query: { limit: 10 } }),
      apiRequest<{ items: AttemptView[] }>('/api/delivery-attempts', { ...opts, query: { limit: 50 } }),
      apiRequest<{ items: DeadLetterView[] }>('/api/dead-letters', {
        ...opts,
        query: { status: 'pending', limit: 100 },
      }),
    ])
      .then(([evRes, attRes, dlqRes]) => {
        if (cancelled) return;
        setErrorMsg(null);
        setEvents(evRes.items);
        setAttempts(attRes.items);
        setDeadLetters(dlqRes.items);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiClientError) setErrorMsg(`${err.code}: ${err.message}`);
        else setErrorMsg(localizeError('INTERNAL', 'Internal server error', locale));
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, locale, timezone]);

  const succeeded = attempts.filter((a) => a.status === 'success' || a.status === 'skipped').length;
  const deliveryRate = attempts.length > 0 ? Math.round((succeeded / attempts.length) * 100) : 100;
  const dlqCount = deadLetters.length;
  const isHealthy = dlqCount === 0 && deliveryRate >= 90;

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

  return (
    <DashboardOverviewView
      title={t('navDashboard', locale)}
      refreshLabel={t('refreshBtn', locale)}
      loadingText={t('loadingText', locale)}
      healthLabel={t('healthStatusLabel', locale)}
      healthValue={isHealthy ? t('healthHealthy', locale) : t('healthDegraded', locale)}
      isHealthy={isHealthy}
      deliveryRateLabel={t('deliveryRateLabel', locale)}
      deliveryRateText={`${deliveryRate}%`}
      dlqCountLabel={t('deadLetterCountLabel', locale)}
      dlqCount={dlqCount}
      quotaTitle={t('quotaUsageTitle', locale)}
      endpointsLabel={t('endpointsUsage', locale)}
      destinationsLabel={t('destinationsUsage', locale)}
      monthlyEventsLabel={t('monthlyEventsUsage', locale)}
      endpointsPercent={endpointsPercent}
      destinationsPercent={destinationsPercent}
      eventsPercent={eventsPercent}
      recentEventsTitle={t('recentEventsTitle', locale)}
      colId={t('colId', locale)}
      colType={t('colType', locale)}
      colStatus={t('colStatus', locale)}
      colCreated={t('colCreated', locale)}
      emptyList={t('emptyList', locale)}
      loading={loading}
      errorMsg={errorMsg}
      tenantPlan={tenantPlan}
      recentEvents={events}
      onRefresh={() => {
        void refreshWorkspace();
        void loadData();
      }}
    />
  );
}
