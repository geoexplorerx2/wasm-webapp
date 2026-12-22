'use client';

import { useState } from 'react';
import { formatTimestamp, localizeStatus, t, type SupportedLocale } from '../../i18n';

export type EndpointItem = {
  id: number;
  name: string;
  endpointKey: string;
  status: string;
  statusLabel?: string;
  signingAlgorithm: string;
  maxPayloadBytes: number;
  createdAt: string;
  createdAtLocal?: string | null;
};

export type DestinationItem = {
  id: number;
  name: string;
  url: string;
  method: string;
  status: string;
  statusLabel?: string;
  signingAlgorithm: string;
  transformRuleId?: number | null;
  maxPayloadBytes: number;
  createdAt: string;
  createdAtLocal?: string | null;
};

export type RuleItem = {
  id: number;
  name: string;
  kind: 'filter' | 'validation' | 'transform';
  expression: unknown;
  createdAt: string;
};

export type SubscriptionItem = {
  id: number;
  endpointId: number;
  destinationId: number;
  enabled: boolean;
  filterRuleId: number | null;
  validationRuleId: number | null;
  transformRuleId?: number | null;
  createdAt: string;
};

type Props = {
  mode: 'endpoints' | 'destinations' | 'rules' | 'subscriptions';
  locale: SupportedLocale;
  timezone: string;
  loading: boolean;
  endpoints: EndpointItem[];
  destinations: DestinationItem[];
  rules: RuleItem[];
  subscriptions: SubscriptionItem[];
  onCreateEndpoint: (input: {
    name: string;
    signingAlgorithm: string;
    signingSecret?: string;
    signatureHeader?: string;
    idempotencyHeader?: string;
  }) => Promise<void>;
  onToggleEndpoint: (ep: EndpointItem) => Promise<void>;
  onDeleteEndpoint: (id: number) => Promise<void>;
  onCreateDestination: (input: {
    name: string;
    url: string;
    method: string;
    signingAlgorithm: string;
    signingSecret?: string;
    signatureHeader?: string;
    transformRuleId?: number | null;
  }) => Promise<void>;
  onToggleDestination: (dest: DestinationItem) => Promise<void>;
  onDeleteDestination: (id: number) => Promise<void>;
  onCreateRule: (input: { name: string; kind: 'filter' | 'validation' | 'transform'; expressionJson: string }) => Promise<void>;
  onDeleteRule: (id: number) => Promise<void>;
  onCreateSubscription: (input: {
    endpointId: number;
    destinationId: number;
    filterRuleId: number | null;
    validationRuleId: number | null;
    transformRuleId?: number | null;
  }) => Promise<void>;
  onToggleSubscription: (sub: SubscriptionItem) => Promise<void>;
  onDeleteSubscription: (id: number) => Promise<void>;
};

export function ResourcesPanel(props: Props) {
  const { mode, locale, timezone, loading } = props;

  // Endpoint form state
  const [epName, setEpName] = useState('');
  const [epAlgo, setEpAlgo] = useState('none');
  const [epSecret, setEpSecret] = useState('');
  const [epSigHeader, setEpSigHeader] = useState('x-signature');
  const [epIdemHeader, setEpIdemHeader] = useState('idempotency-key');

  // Destination form state
  const [destName, setDestName] = useState('');
  const [destUrl, setDestUrl] = useState('');
  const [destMethod, setDestMethod] = useState('POST');
  const [destAlgo, setDestAlgo] = useState('none');
  const [destSecret, setDestSecret] = useState('');
  const [destSigHeader, setDestSigHeader] = useState('x-webhook-signature');
  const [destTransformId, setDestTransformId] = useState<string>('');

  // Rule form state
  const [ruleName, setRuleName] = useState('');
  const [ruleKind, setRuleKind] = useState<'filter' | 'validation' | 'transform'>('filter');
  const [ruleExpr, setRuleExpr] = useState('{"op":"exists","field":"type"}');

  // Subscription form state
  const [subEpId, setSubEpId] = useState<number>(props.endpoints[0]?.id ?? 0);
  const [subDestId, setSubDestId] = useState<number>(props.destinations[0]?.id ?? 0);
  const [subFilterId, setSubFilterId] = useState<string>('');
  const [subValId, setSubValId] = useState<string>('');
  const [subTransformId, setSubTransformId] = useState<string>('');

  if (mode === 'endpoints') {
    return (
      <div className="space-y-6">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await props.onCreateEndpoint({
              name: epName,
              signingAlgorithm: epAlgo,
              signingSecret: epSecret || undefined,
              signatureHeader: epAlgo === 'hmac-sha256' ? epSigHeader : undefined,
              idempotencyHeader: epIdemHeader || undefined,
            });
            setEpName('');
            setEpSecret('');
          }}
          className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
        >
          <h2 className="text-base font-semibold">{t('createEndpointTitle', locale)}</h2>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <input
              required
              value={epName}
              onChange={(e) => setEpName(e.target.value)}
              placeholder={t('nameLabel', locale)}
              className="rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 text-sm dark:border-zinc-700"
            />
            <select
              value={epAlgo}
              onChange={(e) => setEpAlgo(e.target.value)}
              className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-900"
            >
              <option value="none">none</option>
              <option value="hmac-sha256">hmac-sha256</option>
            </select>
            <input
              value={epSecret}
              onChange={(e) => setEpSecret(e.target.value)}
              placeholder={t('signingSecretLabel', locale)}
              className="rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 text-sm dark:border-zinc-700"
            />
            <input
              value={epIdemHeader}
              onChange={(e) => setEpIdemHeader(e.target.value)}
              placeholder={t('idempotencyHeaderLabel', locale)}
              className="rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 text-sm dark:border-zinc-700"
            />
            <button
              type="submit"
              disabled={loading}
              className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {t('createBtn', locale)}
            </button>
          </div>
          {epAlgo === 'hmac-sha256' && (
            <div className="mt-2">
              <input
                value={epSigHeader}
                onChange={(e) => setEpSigHeader(e.target.value)}
                placeholder={t('signatureHeaderLabel', locale)}
                className="rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 text-sm dark:border-zinc-700"
              />
            </div>
          )}
        </form>

        <section className="overflow-x-auto rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <table className="w-full text-start text-sm">
            <thead className="border-b border-zinc-200 text-xs text-zinc-500 dark:border-zinc-800">
              <tr>
                <th className="p-3 text-start">{t('colId', locale)}</th>
                <th className="p-3 text-start">{t('colName', locale)}</th>
                <th className="p-3 text-start">{t('colKey', locale)}</th>
                <th className="p-3 text-start">{t('colStatus', locale)}</th>
                <th className="p-3 text-start">{t('colCreated', locale)}</th>
                <th className="p-3 text-start">{t('colActions', locale)}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {props.endpoints.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-4 text-center text-zinc-500">
                    {t('emptyList', locale)}
                  </td>
                </tr>
              ) : (
                props.endpoints.map((ep) => (
                  <tr key={ep.id}>
                    <td className="p-3 font-mono text-xs">{ep.id}</td>
                    <td className="p-3 font-medium">{ep.name}</td>
                    <td className="p-3 font-mono text-xs">{ep.endpointKey}</td>
                    <td className="p-3">{ep.statusLabel ?? localizeStatus(ep.status, locale)}</td>
                    <td className="p-3 text-xs text-zinc-500">
                      {ep.createdAtLocal ?? formatTimestamp(ep.createdAt, locale, timezone)}
                    </td>
                    <td className="flex gap-2 p-3">
                      <button
                        type="button"
                        onClick={() => void props.onToggleEndpoint(ep)}
                        className="rounded border border-zinc-300 px-2 py-1 text-xs hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                      >
                        {ep.status === 'active' ? t('pauseBtn', locale) : t('activateBtn', locale)}
                      </button>
                      <button
                        type="button"
                        onClick={() => void props.onDeleteEndpoint(ep.id)}
                        className="rounded border border-red-300 px-2 py-1 text-xs text-red-600 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950"
                      >
                        {t('deleteBtn', locale)}
                      </button>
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

  if (mode === 'destinations') {
    return (
      <div className="space-y-6">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await props.onCreateDestination({
              name: destName,
              url: destUrl,
              method: destMethod,
              signingAlgorithm: destAlgo,
              signingSecret: destSecret || undefined,
              signatureHeader: destAlgo === 'hmac-sha256' ? destSigHeader : undefined,
              transformRuleId: destTransformId ? Number(destTransformId) : null,
            });
            setDestName('');
            setDestUrl('');
            setDestSecret('');
            setDestTransformId('');
          }}
          className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
        >
          <h2 className="text-base font-semibold">{t('createDestinationTitle', locale)}</h2>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <input
              required
              value={destName}
              onChange={(e) => setDestName(e.target.value)}
              placeholder={t('nameLabel', locale)}
              className="rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 text-sm dark:border-zinc-700"
            />
            <input
              required
              value={destUrl}
              onChange={(e) => setDestUrl(e.target.value)}
              placeholder={t('urlLabel', locale)}
              className="rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 text-sm lg:col-span-2 dark:border-zinc-700"
            />
            <select
              value={destMethod}
              onChange={(e) => setDestMethod(e.target.value)}
              className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-900"
            >
              <option value="POST">POST</option>
              <option value="PUT">PUT</option>
              <option value="PATCH">PATCH</option>
            </select>
            <select
              value={destAlgo}
              onChange={(e) => setDestAlgo(e.target.value)}
              className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-900"
            >
              <option value="none">none</option>
              <option value="hmac-sha256">hmac-sha256</option>
            </select>
            <button
              type="submit"
              disabled={loading}
              className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {t('createBtn', locale)}
            </button>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <select
              value={destTransformId}
              onChange={(e) => setDestTransformId(e.target.value)}
              className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-900"
            >
              <option value="">Transform: {t('noneOption', locale)}</option>
              {props.rules
                .filter((r) => r.kind === 'transform')
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    Transform: {r.name}
                  </option>
                ))}
            </select>
            {destAlgo === 'hmac-sha256' && (
              <>
                <input
                  value={destSecret}
                  onChange={(e) => setDestSecret(e.target.value)}
                  placeholder={t('signingSecretLabel', locale)}
                  className="rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 text-sm dark:border-zinc-700"
                />
                <input
                  value={destSigHeader}
                  onChange={(e) => setDestSigHeader(e.target.value)}
                  placeholder={t('signatureHeaderLabel', locale)}
                  className="rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 text-sm dark:border-zinc-700"
                />
              </>
            )}
          </div>
        </form>

        <section className="overflow-x-auto rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <table className="w-full text-start text-sm">
            <thead className="border-b border-zinc-200 text-xs text-zinc-500 dark:border-zinc-800">
              <tr>
                <th className="p-3 text-start">{t('colId', locale)}</th>
                <th className="p-3 text-start">{t('colName', locale)}</th>
                <th className="p-3 text-start">{t('colKey', locale)}</th>
                <th className="p-3 text-start">{t('colStatus', locale)}</th>
                <th className="p-3 text-start">{t('colCreated', locale)}</th>
                <th className="p-3 text-start">{t('colActions', locale)}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {props.destinations.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-4 text-center text-zinc-500">
                    {t('emptyList', locale)}
                  </td>
                </tr>
              ) : (
                props.destinations.map((dest) => (
                  <tr key={dest.id}>
                    <td className="p-3 font-mono text-xs">{dest.id}</td>
                    <td className="p-3 font-medium">{dest.name}</td>
                    <td className="p-3 font-mono text-xs">
                      {dest.method} {dest.url}
                    </td>
                    <td className="p-3">{dest.statusLabel ?? localizeStatus(dest.status, locale)}</td>
                    <td className="p-3 text-xs text-zinc-500">
                      {dest.createdAtLocal ?? formatTimestamp(dest.createdAt, locale, timezone)}
                    </td>
                    <td className="flex gap-2 p-3">
                      <button
                        type="button"
                        onClick={() => void props.onToggleDestination(dest)}
                        className="rounded border border-zinc-300 px-2 py-1 text-xs hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                      >
                        {dest.status === 'active' ? t('pauseBtn', locale) : t('activateBtn', locale)}
                      </button>
                      <button
                        type="button"
                        onClick={() => void props.onDeleteDestination(dest.id)}
                        className="rounded border border-red-300 px-2 py-1 text-xs text-red-600 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950"
                      >
                        {t('deleteBtn', locale)}
                      </button>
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

  if (mode === 'rules') {
    return (
      <div className="space-y-6">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await props.onCreateRule({ name: ruleName, kind: ruleKind, expressionJson: ruleExpr });
            setRuleName('');
          }}
          className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
        >
          <h2 className="text-base font-semibold">{t('createRuleTitle', locale)}</h2>
          <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-6">
            <input
              required
              value={ruleName}
              onChange={(e) => setRuleName(e.target.value)}
              placeholder={t('nameLabel', locale)}
              className="rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 text-sm dark:border-zinc-700"
            />
            <select
              value={ruleKind}
              onChange={(e) => setRuleKind(e.target.value as 'filter' | 'validation' | 'transform')}
              className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-900"
            >
              <option value="filter">filter</option>
              <option value="validation">validation</option>
              <option value="transform">transform</option>
            </select>
            <input
              required
              value={ruleExpr}
              onChange={(e) => setRuleExpr(e.target.value)}
              placeholder={t('ruleExpressionLabel', locale)}
              className="rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 font-mono text-xs lg:col-span-3 dark:border-zinc-700"
            />
            <button
              type="submit"
              disabled={loading}
              className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {t('createBtn', locale)}
            </button>
          </div>
        </form>

        <section className="overflow-x-auto rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          <table className="w-full text-start text-sm">
            <thead className="border-b border-zinc-200 text-xs text-zinc-500 dark:border-zinc-800">
              <tr>
                <th className="p-3 text-start">{t('colId', locale)}</th>
                <th className="p-3 text-start">{t('colName', locale)}</th>
                <th className="p-3 text-start">{t('colType', locale)}</th>
                <th className="p-3 text-start">{t('ruleExpressionLabel', locale)}</th>
                <th className="p-3 text-start">{t('colActions', locale)}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {props.rules.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-4 text-center text-zinc-500">
                    {t('emptyList', locale)}
                  </td>
                </tr>
              ) : (
                props.rules.map((rule) => (
                  <tr key={rule.id}>
                    <td className="p-3 font-mono text-xs">{rule.id}</td>
                    <td className="p-3 font-medium">{rule.name}</td>
                    <td className="p-3 font-mono text-xs">{rule.kind}</td>
                    <td className="p-3 font-mono text-xs">{JSON.stringify(rule.expression)}</td>
                    <td className="p-3">
                      <button
                        type="button"
                        onClick={() => void props.onDeleteRule(rule.id)}
                        className="rounded border border-red-300 px-2 py-1 text-xs text-red-600 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950"
                      >
                        {t('deleteBtn', locale)}
                      </button>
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

  return (
    <div className="space-y-6">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await props.onCreateSubscription({
            endpointId: subEpId || props.endpoints[0]?.id || 0,
            destinationId: subDestId || props.destinations[0]?.id || 0,
            filterRuleId: subFilterId ? Number(subFilterId) : null,
            validationRuleId: subValId ? Number(subValId) : null,
            transformRuleId: subTransformId ? Number(subTransformId) : null,
          });
        }}
        className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
      >
        <h2 className="text-base font-semibold">{t('createSubscriptionTitle', locale)}</h2>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <select
            value={subEpId || props.endpoints[0]?.id || ''}
            onChange={(e) => setSubEpId(Number(e.target.value))}
            className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-900"
          >
            {props.endpoints.map((ep) => (
              <option key={ep.id} value={ep.id}>
                #{ep.id} {ep.name}
              </option>
            ))}
          </select>
          <select
            value={subDestId || props.destinations[0]?.id || ''}
            onChange={(e) => setSubDestId(Number(e.target.value))}
            className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-900"
          >
            {props.destinations.map((d) => (
              <option key={d.id} value={d.id}>
                #{d.id} {d.name}
              </option>
            ))}
          </select>
          <select
            value={subFilterId}
            onChange={(e) => setSubFilterId(e.target.value)}
            className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-900"
          >
            <option value="">{t('noneOption', locale)}</option>
            {props.rules
              .filter((r) => r.kind === 'filter')
              .map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
          </select>
          <select
            value={subValId}
            onChange={(e) => setSubValId(e.target.value)}
            className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-900"
          >
            <option value="">{t('noneOption', locale)}</option>
            {props.rules
              .filter((r) => r.kind === 'validation')
              .map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
          </select>
          <select
            value={subTransformId}
            onChange={(e) => setSubTransformId(e.target.value)}
            className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-900"
          >
            <option value="">Transform: {t('noneOption', locale)}</option>
            {props.rules
              .filter((r) => r.kind === 'transform')
              .map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
          </select>
          <button
            type="submit"
            disabled={loading || props.endpoints.length === 0 || props.destinations.length === 0}
            className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {t('createBtn', locale)}
          </button>
        </div>
      </form>

      <section className="overflow-x-auto rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <table className="w-full text-start text-sm">
          <thead className="border-b border-zinc-200 text-xs text-zinc-500 dark:border-zinc-800">
            <tr>
              <th className="p-3 text-start">{t('colId', locale)}</th>
              <th className="p-3 text-start">{t('endpointLabel', locale)}</th>
              <th className="p-3 text-start">{t('destinationLabel', locale)}</th>
              <th className="p-3 text-start">{t('colStatus', locale)}</th>
              <th className="p-3 text-start">{t('colActions', locale)}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {props.subscriptions.length === 0 ? (
              <tr>
                <td colSpan={5} className="p-4 text-center text-zinc-500">
                  {t('emptyList', locale)}
                </td>
              </tr>
            ) : (
              props.subscriptions.map((sub) => (
                <tr key={sub.id}>
                  <td className="p-3 font-mono text-xs">{sub.id}</td>
                  <td className="p-3 font-mono text-xs">{sub.endpointId}</td>
                  <td className="p-3 font-mono text-xs">{sub.destinationId}</td>
                  <td className="p-3">
                    {localizeStatus(sub.enabled ? 'active' : 'paused', locale)}
                  </td>
                  <td className="flex gap-2 p-3">
                    <button
                      type="button"
                      onClick={() => void props.onToggleSubscription(sub)}
                      className="rounded border border-zinc-300 px-2 py-1 text-xs hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                    >
                      {sub.enabled ? t('disableBtn', locale) : t('enableBtn', locale)}
                    </button>
                    <button
                      type="button"
                      onClick={() => void props.onDeleteSubscription(sub.id)}
                      className="rounded border border-red-300 px-2 py-1 text-xs text-red-600 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950"
                    >
                      {t('deleteBtn', locale)}
                    </button>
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
