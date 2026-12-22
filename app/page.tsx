'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  DEFAULT_LOCALE,
  DEFAULT_TIMEZONE,
  getLocaleDir,
  localizeError,
  resolveSupportedLocale,
  t,
  toIntlLocale,
  type SupportedLocale,
} from '../i18n';
import { AuthPanel } from './_components/AuthPanel';
import { ConsoleHeader, type SessionUserView } from './_components/ConsoleHeader';
import {
  LogsAndDlqPanel,
  type AttemptLogItem,
  type DeadLetterLogItem,
  type EventLogItem,
} from './_components/LogsAndDlqPanel';
import { PlansPanel, type PlanItemView, type TenantPlanView } from './_components/PlansPanel';
import {
  ResourcesPanel,
  type DestinationItem,
  type EndpointItem,
  type RuleItem,
  type SubscriptionItem,
} from './_components/ResourcesPanel';
import { ApiClientError, apiRequest } from './_lib/api-client';

type TabKey = 'overview' | 'endpoints' | 'destinations' | 'rules' | 'subscriptions' | 'logs' | 'dlq';

const TABS: Array<{ key: TabKey; labelKey: string }> = [
  { key: 'overview', labelKey: 'tabOverview' },
  { key: 'endpoints', labelKey: 'tabEndpoints' },
  { key: 'destinations', labelKey: 'tabDestinations' },
  { key: 'rules', labelKey: 'tabRules' },
  { key: 'subscriptions', labelKey: 'tabSubscriptions' },
  { key: 'logs', labelKey: 'tabLogs' },
  { key: 'dlq', labelKey: 'tabDlq' },
];

export default function Home() {
  const [locale, setLocale] = useState<SupportedLocale>(DEFAULT_LOCALE);
  const [timezone, setTimezone] = useState<string>(DEFAULT_TIMEZONE);
  const [region, setRegion] = useState<string>('US');
  const [authMode, setAuthMode] = useState<'session' | 'api_key'>('session');
  const [sessionUser, setSessionUser] = useState<SessionUserView | null>(null);
  // Keep API keys strictly in ephemeral memory; never persist full-scope keys to localStorage.
  const [apiKeyDraft, setApiKeyDraft] = useState<string>('');
  const [apiKey, setApiKey] = useState<string>('');
  const [ephemeralInitialKey, setEphemeralInitialKey] = useState<string | null>(null);
  const [revealInitialKey, setRevealInitialKey] = useState<boolean>(false);
  const [tab, setTab] = useState<TabKey>('overview');

  const apiKeyInput = apiKeyDraft;
  const isAuthenticated = authMode === 'session' ? Boolean(sessionUser) : Boolean(apiKey);

  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const [tenantPlan, setTenantPlan] = useState<TenantPlanView | null>(null);
  const [plans, setPlans] = useState<PlanItemView[]>([]);
  const [endpoints, setEndpoints] = useState<EndpointItem[]>([]);
  const [destinations, setDestinations] = useState<DestinationItem[]>([]);
  const [rules, setRules] = useState<RuleItem[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionItem[]>([]);
  const [events, setEvents] = useState<EventLogItem[]>([]);
  const [attempts, setAttempts] = useState<AttemptLogItem[]>([]);
  const [deadLetters, setDeadLetters] = useState<DeadLetterLogItem[]>([]);

  const handleErr = useCallback(
    (err: unknown) => {
      if (err instanceof ApiClientError) {
        setErrorMsg(`${err.code}: ${err.message}`);
        return;
      }
      setErrorMsg(localizeError('INTERNAL', '', locale));
    },
    [locale],
  );

  const fetchAllData = useCallback(
    async (k: string, loc: SupportedLocale, tz: string, reg: string) => {
      const opts = { apiKey: k, locale: loc, timezone: tz };
      const [tp, pl, ep, dest, r, sub, ev, att, dlq] = await Promise.all([
        apiRequest<TenantPlanView>('/api/tenant/plan', { ...opts, query: { region: reg } }),
        apiRequest<{ items: PlanItemView[] }>('/api/plans', { ...opts, query: { region: reg } }),
        apiRequest<{ items: EndpointItem[] }>('/api/endpoints', opts),
        apiRequest<{ items: DestinationItem[] }>('/api/destinations', opts),
        apiRequest<{ items: RuleItem[] }>('/api/rules', opts),
        apiRequest<{ items: SubscriptionItem[] }>('/api/subscriptions', opts),
        apiRequest<{ items: EventLogItem[] }>('/api/events', { ...opts, query: { limit: 25 } }),
        apiRequest<{ items: AttemptLogItem[] }>('/api/delivery-attempts', { ...opts, query: { limit: 25 } }),
        apiRequest<{ items: DeadLetterLogItem[] }>('/api/dead-letters', { ...opts, query: { limit: 25 } }),
      ]);
      return { tp, pl, ep, dest, r, sub, ev, att, dlq };
    },
    [],
  );

  const effectiveKey = authMode === 'api_key' ? apiKey : '';

  const loadAll = useCallback(
    async (keyOverride?: string, locOverride?: SupportedLocale, tzOverride?: string, regOverride?: string) => {
      const k = keyOverride ?? effectiveKey;
      if (authMode === 'api_key' && !k) return;
      if (authMode === 'session' && !sessionUser) return;
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await fetchAllData(k, locOverride ?? locale, tzOverride ?? timezone, regOverride ?? region);
        setTenantPlan(res.tp);
        setPlans(res.pl.items);
        setEndpoints(res.ep.items);
        setDestinations(res.dest.items);
        setRules(res.r.items);
        setSubscriptions(res.sub.items);
        setEvents(res.ev.items);
        setAttempts(res.att.items);
        setDeadLetters(res.dlq.items);
      } catch (err) {
        handleErr(err);
      } finally {
        setLoading(false);
      }
    },
    [authMode, effectiveKey, sessionUser, locale, timezone, region, fetchAllData, handleErr],
  );

  // Sync active locale and writing direction to the root <html> element.
  useEffect(() => {
    document.documentElement.lang = toIntlLocale(locale);
    document.documentElement.dir = getLocaleDir(locale);
  }, [locale]);

  // Check active session cookie on mount.
  useEffect(() => {
    let cancelled = false;
    fetch('/api/auth/me')
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as {
          user: SessionUserView;
          tenant?: { locale: string; timezone: string } | null;
        };
      })
      .then((data) => {
        if (cancelled || !data?.user) return;
        setSessionUser(data.user);
        setAuthMode('session');
        if (data.tenant?.locale) setLocale(resolveSupportedLocale(data.tenant.locale));
        if (data.tenant?.timezone) setTimezone(data.tenant.timezone);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    fetchAllData(effectiveKey, locale, timezone, region)
      .then((res) => {
        if (cancelled) return;
        setErrorMsg(null);
        setTenantPlan(res.tp);
        setPlans(res.pl.items);
        setEndpoints(res.ep.items);
        setDestinations(res.dest.items);
        setRules(res.r.items);
        setSubscriptions(res.sub.items);
        setEvents(res.ev.items);
        setAttempts(res.att.items);
        setDeadLetters(res.dlq.items);
      })
      .catch((err) => {
        if (!cancelled) handleErr(err);
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, effectiveKey, locale, timezone, region, fetchAllData, handleErr]);

  const clearData = () => {
    setTenantPlan(null);
    setPlans([]);
    setEndpoints([]);
    setDestinations([]);
    setRules([]);
    setSubscriptions([]);
    setEvents([]);
    setAttempts([]);
    setDeadLetters([]);
  };

  const handleConnect = () => {
    const trimmed = apiKeyInput.trim();
    if (!trimmed) return;
    setNoticeMsg(null);
    setErrorMsg(null);
    setAuthMode('api_key');
    setApiKeyDraft(trimmed);
    setApiKey(trimmed);
  };

  const handleDisconnect = () => {
    setApiKey('');
    setApiKeyDraft('');
    setEphemeralInitialKey(null);
    setRevealInitialKey(false);
    clearData();
    setErrorMsg(null);
    setNoticeMsg(null);
  };

  const handleLogin = async (input: { email: string; password: string }) => {
    setLoading(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const data = await apiRequest<{
        user: SessionUserView;
        tenant: { locale: string; timezone: string };
      }>('/api/auth/login', {
        apiKey: '',
        locale,
        timezone,
        method: 'POST',
        body: input,
      });
      setSessionUser(data.user);
      setAuthMode('session');
      setLocale(resolveSupportedLocale(data.tenant.locale));
      setTimezone(data.tenant.timezone);
    } catch (err) {
      handleErr(err);
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (input: {
    email: string;
    password: string;
    fullName: string;
    tenantName: string;
  }) => {
    setLoading(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const data = await apiRequest<{
        user: SessionUserView;
        tenant: { locale: string; timezone: string };
        initialApiKey: string;
      }>('/api/auth/register', {
        apiKey: '',
        locale,
        timezone,
        method: 'POST',
        body: { ...input, locale, timezone, region },
      });
      setSessionUser(data.user);
      setAuthMode('session');
      // Show initial API key once in ephemeral state without persisting to browser storage.
      setEphemeralInitialKey(data.initialApiKey);
      setRevealInitialKey(false);
      setNoticeMsg(t('savedNotice', locale));
    } catch (err) {
      handleErr(err);
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    setLoading(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      setSessionUser(null);
      clearData();
      setNoticeMsg(null);
    } finally {
      setLoading(false);
    }
  };

  const handleSeedDemo = async () => {
    setLoading(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const res = await fetch('/api/dev/seed', { method: 'POST' });
      const data = (await res.json()) as { apiKey?: string; error?: string; message?: string };
      if (!res.ok || !data.apiKey) {
        throw new ApiClientError(res.status, data.error ?? 'INTERNAL', data.message ?? '');
      }
      setAuthMode('api_key');
      setApiKeyDraft(data.apiKey);
      setApiKey(data.apiKey);
      setNoticeMsg(t('savedNotice', locale));
    } catch (err) {
      handleErr(err);
    } finally {
      setLoading(false);
    }
  };

  const runAction = async (fn: () => Promise<void>, noticeKey = 'savedNotice') => {
    setLoading(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      await fn();
      setNoticeMsg(t(noticeKey, locale));
      await loadAll();
    } catch (err) {
      handleErr(err);
    } finally {
      setLoading(false);
    }
  };

  const opts = { apiKey: effectiveKey, locale, timezone };

  return (
    <div
      dir={getLocaleDir(locale)}
      className="min-h-screen bg-zinc-50 px-4 py-6 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100"
    >
      <main className="mx-auto max-w-6xl space-y-5">
        <ConsoleHeader
          locale={locale}
          timezone={timezone}
          region={region}
          apiKeyInput={apiKeyInput}
          authMode={authMode}
          sessionUser={sessionUser}
          connected={isAuthenticated}
          loading={loading}
          onLocaleChange={(next) => setLocale(resolveSupportedLocale(next))}
          onTimezoneChange={setTimezone}
          onRegionChange={setRegion}
          onApiKeyInputChange={setApiKeyDraft}
          onAuthModeChange={(mode) => {
            setAuthMode(mode);
            setErrorMsg(null);
          }}
          onConnect={handleConnect}
          onDisconnect={handleDisconnect}
          onLogout={() => void handleLogout()}
          onSaveLocalization={() =>
            void runAction(async () => {
              await apiRequest('/api/tenant/localization', {
                ...opts,
                method: 'PATCH',
                body: { locale, timezone },
              });
            })
          }
          onRefresh={() => void loadAll()}
          onSeedDemo={() => void handleSeedDemo()}
        />

        {errorMsg && (
          <div className="rounded-lg border border-red-300 bg-red-50 px-4 py-2.5 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200">
            {errorMsg}
          </div>
        )}

        {noticeMsg && (
          <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
            {noticeMsg}
          </div>
        )}

        {ephemeralInitialKey && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
            <div className="flex flex-wrap items-center gap-2">
              <span>{t('initialApiKeyNotice', locale)}</span>
              <code className="rounded bg-amber-100 px-2 py-0.5 font-mono text-xs dark:bg-amber-900">
                {revealInitialKey
                  ? ephemeralInitialKey
                  : `${ephemeralInitialKey.slice(0, 12)}${'•'.repeat(16)}`}
              </code>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setRevealInitialKey((v) => !v)}
                className="rounded border border-amber-400 px-2 py-0.5 text-xs font-medium hover:bg-amber-100 dark:border-amber-700 dark:hover:bg-amber-900"
              >
                {revealInitialKey ? 'Hide' : 'Reveal'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setEphemeralInitialKey(null);
                  setRevealInitialKey(false);
                }}
                className="rounded border border-amber-400 px-2 py-0.5 text-xs font-medium hover:bg-amber-100 dark:border-amber-700 dark:hover:bg-amber-900"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {!isAuthenticated ? (
          authMode === 'session' ? (
            <AuthPanel
              locale={locale}
              loading={loading}
              onLogin={handleLogin}
              onRegister={handleRegister}
            />
          ) : (
            <div className="rounded-xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
              {t('authRequiredHint', locale)}
            </div>
          )
        ) : (
          <>
            <nav className="flex flex-wrap gap-2">
              {TABS.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setTab(item.key)}
                  className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                    tab === item.key
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                      : 'border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800'
                  }`}
                >
                  {t(item.labelKey, locale)}
                </button>
              ))}
            </nav>

            {tab === 'overview' && (
              <PlansPanel
                locale={locale}
                tenantPlan={tenantPlan}
                plans={plans}
                loading={loading}
                onSwitchPlan={(planCode) =>
                  void runAction(async () => {
                    await apiRequest('/api/tenant/plan', {
                      ...opts,
                      method: 'PATCH',
                      body: { planCode, region },
                    });
                  })
                }
              />
            )}

            {(tab === 'endpoints' ||
              tab === 'destinations' ||
              tab === 'rules' ||
              tab === 'subscriptions') && (
              <ResourcesPanel
                mode={tab}
                locale={locale}
                timezone={timezone}
                loading={loading}
                endpoints={endpoints}
                destinations={destinations}
                rules={rules}
                subscriptions={subscriptions}
                onCreateEndpoint={(input) =>
                  runAction(async () => {
                    await apiRequest('/api/endpoints', { ...opts, method: 'POST', body: input });
                  })
                }
                onToggleEndpoint={(ep) =>
                  runAction(async () => {
                    await apiRequest(`/api/endpoints/${ep.id}`, {
                      ...opts,
                      method: 'PATCH',
                      body: { status: ep.status === 'active' ? 'paused' : 'active' },
                    });
                  })
                }
                onDeleteEndpoint={(id) =>
                  runAction(async () => {
                    await apiRequest(`/api/endpoints/${id}`, { ...opts, method: 'DELETE' });
                  })
                }
                onCreateDestination={(input) =>
                  runAction(async () => {
                    await apiRequest('/api/destinations', { ...opts, method: 'POST', body: input });
                  })
                }
                onToggleDestination={(dest) =>
                  runAction(async () => {
                    await apiRequest(`/api/destinations/${dest.id}`, {
                      ...opts,
                      method: 'PATCH',
                      body: { status: dest.status === 'active' ? 'paused' : 'active' },
                    });
                  })
                }
                onDeleteDestination={(id) =>
                  runAction(async () => {
                    await apiRequest(`/api/destinations/${id}`, { ...opts, method: 'DELETE' });
                  })
                }
                onCreateRule={(input) =>
                  runAction(async () => {
                    let parsed: unknown;
                    try {
                      parsed = JSON.parse(input.expressionJson);
                    } catch {
                      throw new ApiClientError(422, 'VALIDATION', localizeError('VALIDATION', '', locale));
                    }
                    await apiRequest('/api/rules', {
                      ...opts,
                      method: 'POST',
                      body: { name: input.name, kind: input.kind, expression: parsed },
                    });
                  })
                }
                onDeleteRule={(id) =>
                  runAction(async () => {
                    await apiRequest(`/api/rules/${id}`, { ...opts, method: 'DELETE' });
                  })
                }
                onCreateSubscription={(input) =>
                  runAction(async () => {
                    await apiRequest('/api/subscriptions', { ...opts, method: 'POST', body: input });
                  })
                }
                onToggleSubscription={(sub) =>
                  runAction(async () => {
                    await apiRequest(`/api/subscriptions/${sub.id}`, {
                      ...opts,
                      method: 'PATCH',
                      body: { enabled: !sub.enabled },
                    });
                  })
                }
                onDeleteSubscription={(id) =>
                  runAction(async () => {
                    await apiRequest(`/api/subscriptions/${id}`, { ...opts, method: 'DELETE' });
                  })
                }
              />
            )}

            {(tab === 'logs' || tab === 'dlq') && (
              <LogsAndDlqPanel
                mode={tab}
                locale={locale}
                timezone={timezone}
                loading={loading}
                events={events}
                attempts={attempts}
                deadLetters={deadLetters}
                onReplay={(id) =>
                  runAction(
                    async () => {
                      const dlq = deadLetters.find((d) => d.id === id);
                      const ev = dlq ? events.find((e) => e.id === dlq.eventId) : undefined;
                      await apiRequest(`/api/dead-letters/${id}/replay`, {
                        ...opts,
                        method: 'POST',
                        query: {
                          createdAt: dlq?.createdAt,
                          eventCreatedAt: ev?.createdAt,
                        },
                      });
                    },
                    'replayedNotice',
                  )
                }
                onDiscard={(id) =>
                  runAction(
                    async () => {
                      const dlq = deadLetters.find((d) => d.id === id);
                      await apiRequest(`/api/dead-letters/${id}/discard`, {
                        ...opts,
                        method: 'POST',
                        query: {
                          createdAt: dlq?.createdAt,
                        },
                      });
                    },
                    'discardedNotice',
                  )
                }
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}
