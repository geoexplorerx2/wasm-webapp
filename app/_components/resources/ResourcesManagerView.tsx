'use client';

import Link from 'next/link';
import type { DestinationView, EndpointView, RuleView, SubscriptionView } from '../phase1/types';

export type ResourceTab = 'endpoints' | 'destinations' | 'subscriptions';

type Props = {
  activeTab: ResourceTab;
  tabs: Array<{ id: ResourceTab; href: string; label: string }>;
  labels: Record<string, string>;
  loading: boolean;
  errorMsg: string | null;
  noticeMsg: string | null;
  endpoints: EndpointView[];
  destinations: DestinationView[];
  rules: RuleView[];
  subscriptions: SubscriptionView[];
  epName: string;
  epAlgo: string;
  epSecret: string;
  epSigHeader: string;
  epIdemHeader: string;
  destName: string;
  destUrl: string;
  destMethod: string;
  destAlgo: string;
  destSecret: string;
  destSigHeader: string;
  destTransformId: string;
  subEpId: string;
  subDestId: string;
  subFilterId: string;
  subValId: string;
  subTransformId: string;
  onEpNameChange: (v: string) => void;
  onEpAlgoChange: (v: string) => void;
  onEpSecretChange: (v: string) => void;
  onEpSigHeaderChange: (v: string) => void;
  onEpIdemHeaderChange: (v: string) => void;
  onCreateEndpoint: () => void;
  onToggleEndpoint: (ep: EndpointView) => void;
  onDeleteEndpoint: (id: number) => void;
  onDestNameChange: (v: string) => void;
  onDestUrlChange: (v: string) => void;
  onDestMethodChange: (v: string) => void;
  onDestAlgoChange: (v: string) => void;
  onDestSecretChange: (v: string) => void;
  onDestSigHeaderChange: (v: string) => void;
  onDestTransformIdChange: (v: string) => void;
  onCreateDestination: () => void;
  onToggleDestination: (dest: DestinationView) => void;
  onDeleteDestination: (id: number) => void;
  onSubEpIdChange: (v: string) => void;
  onSubDestIdChange: (v: string) => void;
  onSubFilterIdChange: (v: string) => void;
  onSubValIdChange: (v: string) => void;
  onSubTransformIdChange: (v: string) => void;
  onCreateSubscription: () => void;
  onToggleSubscription: (sub: SubscriptionView) => void;
  onDeleteSubscription: (id: number) => void;
};

export function ResourcesManagerView(props: Props) {
  const { activeTab, tabs, labels, loading, errorMsg, noticeMsg } = props;
  const filterRules = props.rules.filter((r) => r.kind === 'filter');
  const validationRules = props.rules.filter((r) => r.kind === 'validation');
  const transformRules = props.rules.filter((r) => r.kind === 'transform');

  return (
    <div id="res-root" className="space-y-6">
      <nav id="res-tabs" className="flex flex-wrap gap-2">
        {tabs.map((tab) => (
          <Link
            key={tab.id}
            id={`res-tab-${tab.id}`}
            href={tab.href}
            className={`rounded-lg px-3.5 py-2 text-sm font-medium transition ${
              activeTab === tab.id
                ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                : 'border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800'
            }`}
          >
            <span id={`res-tab-label-${tab.id}`}>{tab.label}</span>
          </Link>
        ))}
      </nav>

      {errorMsg && (
        <div
          id="res-error-banner"
          className="rounded-lg border border-red-300 bg-red-50 px-4 py-2.5 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
        >
          {errorMsg}
        </div>
      )}

      {noticeMsg && (
        <div
          id="res-notice-banner"
          className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200"
        >
          {noticeMsg}
        </div>
      )}

      {activeTab === 'endpoints' && (
        <div id="res-endpoints-panel" className="space-y-6">
          <form
            id="res-ep-form"
            onSubmit={(e) => {
              e.preventDefault();
              props.onCreateEndpoint();
            }}
            className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
          >
            <h2 id="res-ep-form-title" className="text-base font-semibold">
              {labels.createEndpointTitle}
            </h2>
            <div id="res-ep-form-grid" className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <input
                id="res-ep-name-input"
                required
                value={props.epName}
                onChange={(e) => props.onEpNameChange(e.target.value)}
                placeholder={labels.nameLabel}
                className="rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 text-sm dark:border-zinc-700"
              />
              <select
                id="res-ep-algo-select"
                dir="ltr"
                value={props.epAlgo}
                onChange={(e) => props.onEpAlgoChange(e.target.value)}
                className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950"
              >
                <option id="res-ep-algo-none" value="none">none</option>
                <option id="res-ep-algo-hmac" value="hmac-sha256">hmac-sha256</option>
              </select>
              <input
                id="res-ep-secret-input"
                dir="ltr"
                value={props.epSecret}
                onChange={(e) => props.onEpSecretChange(e.target.value)}
                placeholder={labels.signingSecretLabel}
                className="rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 font-mono text-sm dark:border-zinc-700"
              />
              <input
                id="res-ep-idem-input"
                dir="ltr"
                value={props.epIdemHeader}
                onChange={(e) => props.onEpIdemHeaderChange(e.target.value)}
                placeholder={labels.idempotencyHeaderLabel}
                className="rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 font-mono text-sm dark:border-zinc-700"
              />
              <button
                id="res-ep-submit-btn"
                type="submit"
                disabled={loading}
                className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {labels.createBtn}
              </button>
            </div>
            {props.epAlgo === 'hmac-sha256' && (
              <div id="res-ep-sig-row" className="mt-3">
                <input
                  id="res-ep-sig-header-input"
                  dir="ltr"
                  value={props.epSigHeader}
                  onChange={(e) => props.onEpSigHeaderChange(e.target.value)}
                  placeholder={labels.signatureHeaderLabel}
                  className="rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 font-mono text-sm dark:border-zinc-700"
                />
              </div>
            )}
          </form>

          <section
            id="res-ep-table-card"
            className="overflow-x-auto rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
          >
            <table id="res-ep-table" className="w-full text-start text-sm">
              <thead id="res-ep-thead" className="border-b border-zinc-200 text-xs text-zinc-500 dark:border-zinc-800">
                <tr id="res-ep-head-row">
                  <th id="res-ep-th-id" className="p-3 text-start">{labels.colId}</th>
                  <th id="res-ep-th-name" className="p-3 text-start">{labels.colName}</th>
                  <th id="res-ep-th-key" className="p-3 text-start">{labels.colKey}</th>
                  <th id="res-ep-th-status" className="p-3 text-start">{labels.colStatus}</th>
                  <th id="res-ep-th-created" className="p-3 text-start">{labels.colCreated}</th>
                  <th id="res-ep-th-actions" className="p-3 text-start">{labels.colActions}</th>
                </tr>
              </thead>
              <tbody id="res-ep-tbody" className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {props.endpoints.length === 0 ? (
                  <tr id="res-ep-empty-row">
                    <td id="res-ep-empty-cell" colSpan={6} className="p-4 text-center text-zinc-500">
                      {labels.emptyList}
                    </td>
                  </tr>
                ) : (
                  props.endpoints.map((ep) => (
                    <tr id={`res-ep-row-${ep.id}`} key={ep.id}>
                      <td id={`res-ep-id-${ep.id}`} dir="ltr" className="p-3 font-mono text-xs">{ep.id}</td>
                      <td id={`res-ep-name-${ep.id}`} className="p-3 font-medium">{ep.name}</td>
                      <td id={`res-ep-key-${ep.id}`} dir="ltr" className="p-3 font-mono text-xs">{ep.endpointKey}</td>
                      <td id={`res-ep-status-${ep.id}`} className="p-3 text-xs">{ep.statusLabel ?? ep.status}</td>
                      <td id={`res-ep-created-${ep.id}`} className="p-3 text-xs text-zinc-500">
                        {ep.createdAtLocal ?? ep.createdAt}
                      </td>
                      <td id={`res-ep-actions-${ep.id}`} className="flex gap-2 p-3">
                        <button
                          id={`res-ep-toggle-${ep.id}`}
                          type="button"
                          onClick={() => props.onToggleEndpoint(ep)}
                          className="rounded border border-zinc-300 px-2 py-1 text-xs hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                        >
                          {ep.status === 'active' ? labels.pauseBtn : labels.activateBtn}
                        </button>
                        <button
                          id={`res-ep-delete-${ep.id}`}
                          type="button"
                          onClick={() => props.onDeleteEndpoint(ep.id)}
                          className="rounded border border-red-300 px-2 py-1 text-xs text-red-600 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950"
                        >
                          {labels.deleteBtn}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </section>
        </div>
      )}

      {activeTab === 'destinations' && (
        <div id="res-destinations-panel" className="space-y-6">
          <form
            id="res-dest-form"
            onSubmit={(e) => {
              e.preventDefault();
              props.onCreateDestination();
            }}
            className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
          >
            <h2 id="res-dest-form-title" className="text-base font-semibold">
              {labels.createDestinationTitle}
            </h2>
            <div id="res-dest-form-grid" className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
              <input
                id="res-dest-name-input"
                required
                value={props.destName}
                onChange={(e) => props.onDestNameChange(e.target.value)}
                placeholder={labels.nameLabel}
                className="rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 text-sm dark:border-zinc-700"
              />
              <input
                id="res-dest-url-input"
                required
                dir="ltr"
                value={props.destUrl}
                onChange={(e) => props.onDestUrlChange(e.target.value)}
                placeholder={labels.urlLabel}
                className="rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 font-mono text-sm lg:col-span-2 dark:border-zinc-700"
              />
              <select
                id="res-dest-method-select"
                dir="ltr"
                value={props.destMethod}
                onChange={(e) => props.onDestMethodChange(e.target.value)}
                className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950"
              >
                <option id="res-dest-method-post" value="POST">POST</option>
                <option id="res-dest-method-put" value="PUT">PUT</option>
                <option id="res-dest-method-patch" value="PATCH">PATCH</option>
              </select>
              <select
                id="res-dest-algo-select"
                dir="ltr"
                value={props.destAlgo}
                onChange={(e) => props.onDestAlgoChange(e.target.value)}
                className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950"
              >
                <option id="res-dest-algo-none" value="none">none</option>
                <option id="res-dest-algo-hmac" value="hmac-sha256">hmac-sha256</option>
              </select>
              <button
                id="res-dest-submit-btn"
                type="submit"
                disabled={loading}
                className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {labels.createBtn}
              </button>
            </div>
            <div id="res-dest-extra-row" className="mt-3 flex flex-wrap gap-2">
              <select
                id="res-dest-transform-select"
                value={props.destTransformId}
                onChange={(e) => props.onDestTransformIdChange(e.target.value)}
                className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-950"
              >
                <option id="res-dest-transform-none" value="">
                  {labels.transformRuleLabel}: {labels.noneOption}
                </option>
                {transformRules.map((r) => (
                  <option id={`res-dest-transform-opt-${r.id}`} key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
              {props.destAlgo === 'hmac-sha256' && (
                <input
                  id="res-dest-secret-input"
                  dir="ltr"
                  value={props.destSecret}
                  onChange={(e) => props.onDestSecretChange(e.target.value)}
                  placeholder={labels.signingSecretLabel}
                  className="rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 font-mono text-sm dark:border-zinc-700"
                />
              )}
              {props.destAlgo === 'hmac-sha256' && (
                <input
                  id="res-dest-sig-header-input"
                  dir="ltr"
                  value={props.destSigHeader}
                  onChange={(e) => props.onDestSigHeaderChange(e.target.value)}
                  placeholder={labels.signatureHeaderLabel}
                  className="rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 font-mono text-sm dark:border-zinc-700"
                />
              )}
            </div>
          </form>

          <section
            id="res-dest-table-card"
            className="overflow-x-auto rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
          >
            <table id="res-dest-table" className="w-full text-start text-sm">
              <thead id="res-dest-thead" className="border-b border-zinc-200 text-xs text-zinc-500 dark:border-zinc-800">
                <tr id="res-dest-head-row">
                  <th id="res-dest-th-id" className="p-3 text-start">{labels.colId}</th>
                  <th id="res-dest-th-name" className="p-3 text-start">{labels.colName}</th>
                  <th id="res-dest-th-url" className="p-3 text-start">{labels.colKey}</th>
                  <th id="res-dest-th-status" className="p-3 text-start">{labels.colStatus}</th>
                  <th id="res-dest-th-created" className="p-3 text-start">{labels.colCreated}</th>
                  <th id="res-dest-th-actions" className="p-3 text-start">{labels.colActions}</th>
                </tr>
              </thead>
              <tbody id="res-dest-tbody" className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {props.destinations.length === 0 ? (
                  <tr id="res-dest-empty-row">
                    <td id="res-dest-empty-cell" colSpan={6} className="p-4 text-center text-zinc-500">
                      {labels.emptyList}
                    </td>
                  </tr>
                ) : (
                  props.destinations.map((dest) => (
                    <tr id={`res-dest-row-${dest.id}`} key={dest.id}>
                      <td id={`res-dest-id-${dest.id}`} dir="ltr" className="p-3 font-mono text-xs">{dest.id}</td>
                      <td id={`res-dest-name-${dest.id}`} className="p-3 font-medium">{dest.name}</td>
                      <td id={`res-dest-url-${dest.id}`} dir="ltr" className="p-3 font-mono text-xs">
                        {dest.method} {dest.url}
                      </td>
                      <td id={`res-dest-status-${dest.id}`} className="p-3 text-xs">{dest.statusLabel ?? dest.status}</td>
                      <td id={`res-dest-created-${dest.id}`} className="p-3 text-xs text-zinc-500">
                        {dest.createdAtLocal ?? dest.createdAt}
                      </td>
                      <td id={`res-dest-actions-${dest.id}`} className="flex gap-2 p-3">
                        <button
                          id={`res-dest-toggle-${dest.id}`}
                          type="button"
                          onClick={() => props.onToggleDestination(dest)}
                          className="rounded border border-zinc-300 px-2 py-1 text-xs hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                        >
                          {dest.status === 'active' ? labels.pauseBtn : labels.activateBtn}
                        </button>
                        <button
                          id={`res-dest-delete-${dest.id}`}
                          type="button"
                          onClick={() => props.onDeleteDestination(dest.id)}
                          className="rounded border border-red-300 px-2 py-1 text-xs text-red-600 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950"
                        >
                          {labels.deleteBtn}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </section>
        </div>
      )}

      {activeTab === 'subscriptions' && (
        <div id="res-subscriptions-panel" className="space-y-6">
          <form
            id="res-sub-form"
            onSubmit={(e) => {
              e.preventDefault();
              props.onCreateSubscription();
            }}
            className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
          >
            <h2 id="res-sub-form-title" className="text-base font-semibold">
              {labels.createSubscriptionTitle}
            </h2>
            <div id="res-sub-form-grid" className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
              <select
                id="res-sub-ep-select"
                value={props.subEpId}
                onChange={(e) => props.onSubEpIdChange(e.target.value)}
                className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-950"
              >
                {props.endpoints.map((ep) => (
                  <option id={`res-sub-ep-opt-${ep.id}`} key={ep.id} value={String(ep.id)}>
                    #{ep.id} {ep.name}
                  </option>
                ))}
              </select>
              <select
                id="res-sub-dest-select"
                value={props.subDestId}
                onChange={(e) => props.onSubDestIdChange(e.target.value)}
                className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-950"
              >
                {props.destinations.map((dest) => (
                  <option id={`res-sub-dest-opt-${dest.id}`} key={dest.id} value={String(dest.id)}>
                    #{dest.id} {dest.name}
                  </option>
                ))}
              </select>
              <select
                id="res-sub-filter-select"
                value={props.subFilterId}
                onChange={(e) => props.onSubFilterIdChange(e.target.value)}
                className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-950"
              >
                <option id="res-sub-filter-none" value="">{labels.filterRuleLabel}: {labels.noneOption}</option>
                {filterRules.map((r) => (
                  <option id={`res-sub-filter-opt-${r.id}`} key={r.id} value={String(r.id)}>{r.name}</option>
                ))}
              </select>
              <select
                id="res-sub-val-select"
                value={props.subValId}
                onChange={(e) => props.onSubValIdChange(e.target.value)}
                className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-950"
              >
                <option id="res-sub-val-none" value="">{labels.validationRuleLabel}: {labels.noneOption}</option>
                {validationRules.map((r) => (
                  <option id={`res-sub-val-opt-${r.id}`} key={r.id} value={String(r.id)}>{r.name}</option>
                ))}
              </select>
              <select
                id="res-sub-transform-select"
                value={props.subTransformId}
                onChange={(e) => props.onSubTransformIdChange(e.target.value)}
                className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-950"
              >
                <option id="res-sub-transform-none" value="">{labels.transformRuleLabel}: {labels.noneOption}</option>
                {transformRules.map((r) => (
                  <option id={`res-sub-transform-opt-${r.id}`} key={r.id} value={String(r.id)}>{r.name}</option>
                ))}
              </select>
              <button
                id="res-sub-submit-btn"
                type="submit"
                disabled={loading || props.endpoints.length === 0 || props.destinations.length === 0}
                className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {labels.createBtn}
              </button>
            </div>
          </form>

          <section
            id="res-sub-table-card"
            className="overflow-x-auto rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
          >
            <table id="res-sub-table" className="w-full text-start text-sm">
              <thead id="res-sub-thead" className="border-b border-zinc-200 text-xs text-zinc-500 dark:border-zinc-800">
                <tr id="res-sub-head-row">
                  <th id="res-sub-th-id" className="p-3 text-start">{labels.colId}</th>
                  <th id="res-sub-th-ep" className="p-3 text-start">{labels.endpointLabel}</th>
                  <th id="res-sub-th-dest" className="p-3 text-start">{labels.destinationLabel}</th>
                  <th id="res-sub-th-status" className="p-3 text-start">{labels.colStatus}</th>
                  <th id="res-sub-th-actions" className="p-3 text-start">{labels.colActions}</th>
                </tr>
              </thead>
              <tbody id="res-sub-tbody" className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {props.subscriptions.length === 0 ? (
                  <tr id="res-sub-empty-row">
                    <td id="res-sub-empty-cell" colSpan={5} className="p-4 text-center text-zinc-500">
                      {labels.emptyList}
                    </td>
                  </tr>
                ) : (
                  props.subscriptions.map((sub) => (
                    <tr id={`res-sub-row-${sub.id}`} key={sub.id}>
                      <td id={`res-sub-id-${sub.id}`} dir="ltr" className="p-3 font-mono text-xs">{sub.id}</td>
                      <td id={`res-sub-ep-${sub.id}`} dir="ltr" className="p-3 font-mono text-xs">#{sub.endpointId}</td>
                      <td id={`res-sub-dest-${sub.id}`} dir="ltr" className="p-3 font-mono text-xs">#{sub.destinationId}</td>
                      <td id={`res-sub-status-${sub.id}`} className="p-3 text-xs">
                        {sub.enabled ? labels.statusActive : labels.statusPaused}
                      </td>
                      <td id={`res-sub-actions-${sub.id}`} className="flex gap-2 p-3">
                        <button
                          id={`res-sub-toggle-${sub.id}`}
                          type="button"
                          onClick={() => props.onToggleSubscription(sub)}
                          className="rounded border border-zinc-300 px-2 py-1 text-xs hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                        >
                          {sub.enabled ? labels.disableBtn : labels.enableBtn}
                        </button>
                        <button
                          id={`res-sub-delete-${sub.id}`}
                          type="button"
                          onClick={() => props.onDeleteSubscription(sub.id)}
                          className="rounded border border-red-300 px-2 py-1 text-xs text-red-600 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950"
                        >
                          {labels.deleteBtn}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </section>
        </div>
      )}
    </div>
  );
}
