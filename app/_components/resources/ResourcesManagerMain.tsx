'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { localizeError, localizeStatus, t } from '../../../i18n';
import { ApiClientError, apiRequest } from '../../_lib/api-client';
import type { DestinationView, EndpointView, RuleView, SubscriptionView } from '../phase1/types';
import { useWorkspace } from '../phase1/WorkspaceContext';
import { ResourcesManagerView, type ResourceTab } from './ResourcesManagerView';

export function ResourcesManagerMain({ initialTab }: { initialTab: ResourceTab }) {
  const { locale, timezone, isAuthenticated, refreshWorkspace } = useWorkspace();
  const [endpoints, setEndpoints] = useState<EndpointView[]>([]);
  const [destinations, setDestinations] = useState<DestinationView[]>([]);
  const [rules, setRules] = useState<RuleView[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionView[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const [epName, setEpName] = useState('');
  const [epAlgo, setEpAlgo] = useState('none');
  const [epSecret, setEpSecret] = useState('');
  const [epSigHeader, setEpSigHeader] = useState('x-signature');
  const [epIdemHeader, setEpIdemHeader] = useState('idempotency-key');

  const [destName, setDestName] = useState('');
  const [destUrl, setDestUrl] = useState('');
  const [destMethod, setDestMethod] = useState('POST');
  const [destAlgo, setDestAlgo] = useState('none');
  const [destSecret, setDestSecret] = useState('');
  const [destSigHeader, setDestSigHeader] = useState('x-webhook-signature');
  const [destTransformId, setDestTransformId] = useState('');

  const [subEpId, setSubEpId] = useState('');
  const [subDestId, setSubDestId] = useState('');
  const [subFilterId, setSubFilterId] = useState('');
  const [subValId, setSubValId] = useState('');
  const [subTransformId, setSubTransformId] = useState('');

  const loadAll = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    setErrorMsg(null);
    const opts = { apiKey: '', locale, timezone };
    try {
      const [epRes, destRes, ruleRes, subRes] = await Promise.all([
        apiRequest<{ items: EndpointView[] }>('/api/endpoints', opts),
        apiRequest<{ items: DestinationView[] }>('/api/destinations', opts),
        apiRequest<{ items: RuleView[] }>('/api/rules', opts),
        apiRequest<{ items: SubscriptionView[] }>('/api/subscriptions', opts),
      ]);
      setEndpoints(epRes.items);
      setDestinations(destRes.items);
      setRules(ruleRes.items);
      setSubscriptions(subRes.items);
      if (!subEpId && epRes.items[0]) setSubEpId(String(epRes.items[0].id));
      if (!subDestId && destRes.items[0]) setSubDestId(String(destRes.items[0].id));
    } catch (err) {
      if (err instanceof ApiClientError) setErrorMsg(`${err.code}: ${err.message}`);
      else setErrorMsg(localizeError('INTERNAL', 'Internal server error', locale));
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, locale, subDestId, subEpId, timezone]);

  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    const opts = { apiKey: '', locale, timezone };
    Promise.all([
      apiRequest<{ items: EndpointView[] }>('/api/endpoints', opts),
      apiRequest<{ items: DestinationView[] }>('/api/destinations', opts),
      apiRequest<{ items: RuleView[] }>('/api/rules', opts),
      apiRequest<{ items: SubscriptionView[] }>('/api/subscriptions', opts),
    ])
      .then(([epRes, destRes, ruleRes, subRes]) => {
        if (cancelled) return;
        setErrorMsg(null);
        setEndpoints(epRes.items);
        setDestinations(destRes.items);
        setRules(ruleRes.items);
        setSubscriptions(subRes.items);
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

  const runAction = async (fn: () => Promise<void>) => {
    setLoading(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      await fn();
      setNoticeMsg(t('savedNotice', locale));
      await Promise.all([loadAll(), refreshWorkspace()]);
    } catch (err) {
      if (err instanceof ApiClientError) setErrorMsg(`${err.code}: ${err.message}`);
      else setErrorMsg(localizeError('INTERNAL', 'Internal server error', locale));
    } finally {
      setLoading(false);
    }
  };

  const tabs = useMemo(
    () => [
      { id: 'endpoints' as const, href: '/endpoints', label: t('navEndpoints', locale) },
      { id: 'destinations' as const, href: '/destinations', label: t('navDestinations', locale) },
      { id: 'subscriptions' as const, href: '/subscriptions', label: t('navSubscriptions', locale) },
    ],
    [locale],
  );

  const labels = useMemo(
    () => ({
      createEndpointTitle: t('createEndpointTitle', locale),
      createDestinationTitle: t('createDestinationTitle', locale),
      createSubscriptionTitle: t('createSubscriptionTitle', locale),
      nameLabel: t('nameLabel', locale),
      urlLabel: t('urlLabel', locale),
      signingSecretLabel: t('signingSecretLabel', locale),
      signatureHeaderLabel: t('signatureHeaderLabel', locale),
      idempotencyHeaderLabel: t('idempotencyHeaderLabel', locale),
      endpointLabel: t('endpointLabel', locale),
      destinationLabel: t('destinationLabel', locale),
      filterRuleLabel: t('filterRuleLabel', locale),
      validationRuleLabel: t('validationRuleLabel', locale),
      transformRuleLabel: t('transformRuleLabel', locale),
      noneOption: t('noneOption', locale),
      createBtn: t('createBtn', locale),
      pauseBtn: t('pauseBtn', locale),
      activateBtn: t('activateBtn', locale),
      enableBtn: t('enableBtn', locale),
      disableBtn: t('disableBtn', locale),
      deleteBtn: t('deleteBtn', locale),
      colId: t('colId', locale),
      colName: t('colName', locale),
      colKey: t('colKey', locale),
      colStatus: t('colStatus', locale),
      colCreated: t('colCreated', locale),
      colActions: t('colActions', locale),
      emptyList: t('emptyList', locale),
      statusActive: localizeStatus('active', locale),
      statusPaused: localizeStatus('paused', locale),
    }),
    [locale],
  );

  const opts = { apiKey: '', locale, timezone };

  return (
    <ResourcesManagerView
      activeTab={initialTab}
      tabs={tabs}
      labels={labels}
      loading={loading}
      errorMsg={errorMsg}
      noticeMsg={noticeMsg}
      endpoints={endpoints}
      destinations={destinations}
      rules={rules}
      subscriptions={subscriptions}
      epName={epName}
      epAlgo={epAlgo}
      epSecret={epSecret}
      epSigHeader={epSigHeader}
      epIdemHeader={epIdemHeader}
      destName={destName}
      destUrl={destUrl}
      destMethod={destMethod}
      destAlgo={destAlgo}
      destSecret={destSecret}
      destSigHeader={destSigHeader}
      destTransformId={destTransformId}
      subEpId={subEpId || (endpoints[0] ? String(endpoints[0].id) : '')}
      subDestId={subDestId || (destinations[0] ? String(destinations[0].id) : '')}
      subFilterId={subFilterId}
      subValId={subValId}
      subTransformId={subTransformId}
      onEpNameChange={setEpName}
      onEpAlgoChange={setEpAlgo}
      onEpSecretChange={setEpSecret}
      onEpSigHeaderChange={setEpSigHeader}
      onEpIdemHeaderChange={setEpIdemHeader}
      onCreateEndpoint={() =>
        void runAction(async () => {
          await apiRequest('/api/endpoints', {
            ...opts,
            method: 'POST',
            body: {
              name: epName,
              signingAlgorithm: epAlgo,
              signingSecret: epSecret || undefined,
              signatureHeader: epAlgo === 'hmac-sha256' ? epSigHeader : undefined,
              idempotencyHeader: epIdemHeader || undefined,
            },
          });
          setEpName('');
          setEpSecret('');
        })
      }
      onToggleEndpoint={(ep) =>
        void runAction(async () => {
          await apiRequest(`/api/endpoints/${ep.id}`, {
            ...opts,
            method: 'PATCH',
            body: { status: ep.status === 'active' ? 'paused' : 'active' },
          });
        })
      }
      onDeleteEndpoint={(id) =>
        void runAction(async () => {
          await apiRequest(`/api/endpoints/${id}`, { ...opts, method: 'DELETE' });
        })
      }
      onDestNameChange={setDestName}
      onDestUrlChange={setDestUrl}
      onDestMethodChange={setDestMethod}
      onDestAlgoChange={setDestAlgo}
      onDestSecretChange={setDestSecret}
      onDestSigHeaderChange={setDestSigHeader}
      onDestTransformIdChange={setDestTransformId}
      onCreateDestination={() =>
        void runAction(async () => {
          await apiRequest('/api/destinations', {
            ...opts,
            method: 'POST',
            body: {
              name: destName,
              url: destUrl,
              method: destMethod,
              signingAlgorithm: destAlgo,
              signingSecret: destSecret || undefined,
              signatureHeader: destAlgo === 'hmac-sha256' ? destSigHeader : undefined,
              transformRuleId: destTransformId ? Number(destTransformId) : null,
            },
          });
          setDestName('');
          setDestUrl('');
          setDestSecret('');
          setDestTransformId('');
        })
      }
      onToggleDestination={(dest) =>
        void runAction(async () => {
          await apiRequest(`/api/destinations/${dest.id}`, {
            ...opts,
            method: 'PATCH',
            body: { status: dest.status === 'active' ? 'paused' : 'active' },
          });
        })
      }
      onDeleteDestination={(id) =>
        void runAction(async () => {
          await apiRequest(`/api/destinations/${id}`, { ...opts, method: 'DELETE' });
        })
      }
      onSubEpIdChange={setSubEpId}
      onSubDestIdChange={setSubDestId}
      onSubFilterIdChange={setSubFilterId}
      onSubValIdChange={setSubValId}
      onSubTransformIdChange={setSubTransformId}
      onCreateSubscription={() =>
        void runAction(async () => {
          await apiRequest('/api/subscriptions', {
            ...opts,
            method: 'POST',
            body: {
              endpointId: Number(subEpId || endpoints[0]?.id || 0),
              destinationId: Number(subDestId || destinations[0]?.id || 0),
              filterRuleId: subFilterId ? Number(subFilterId) : null,
              validationRuleId: subValId ? Number(subValId) : null,
              transformRuleId: subTransformId ? Number(subTransformId) : null,
            },
          });
        })
      }
      onToggleSubscription={(sub) =>
        void runAction(async () => {
          await apiRequest(`/api/subscriptions/${sub.id}`, {
            ...opts,
            method: 'PATCH',
            body: { enabled: !sub.enabled },
          });
        })
      }
      onDeleteSubscription={(id) =>
        void runAction(async () => {
          await apiRequest(`/api/subscriptions/${id}`, { ...opts, method: 'DELETE' });
        })
      }
    />
  );
}
