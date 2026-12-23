'use client';

import Link from 'next/link';
import type { AttemptView, DeadLetterView, EventView } from '../phase1/types';

export type LogTab = 'events' | 'dead-letters';

type Props = {
  activeTab: LogTab;
  tabs: Array<{ id: LogTab; href: string; label: string }>;
  labels: Record<string, string>;
  statusOptions: Array<{ value: string; label: string }>;
  statusFilter: string;
  searchQuery: string;
  loading: boolean;
  errorMsg: string | null;
  noticeMsg: string | null;
  events: EventView[];
  deadLetters: DeadLetterView[];
  selectedEvent: EventView | null;
  selectedDlq: DeadLetterView | null;
  selectedAttempts: AttemptView[];
  formattedHeaders: string;
  formattedPayload: string;
  onStatusFilterChange: (value: string) => void;
  onSearchQueryChange: (value: string) => void;
  onRefresh: () => void;
  onSelectEvent: (ev: EventView) => void;
  onSelectDlq: (dlq: DeadLetterView) => void;
  onCloseDrawer: () => void;
  onReplay: (dlq: DeadLetterView) => void;
  onDiscard: (dlq: DeadLetterView) => void;
};

export function EventsDlqView(props: Props) {
  const { activeTab, tabs, labels, loading, errorMsg, noticeMsg } = props;
  const drawerOpen = Boolean(props.selectedEvent || props.selectedDlq);

  return (
    <div id="logs-root" className="space-y-6">
      <div id="logs-header" className="flex flex-wrap items-center justify-between gap-3">
        <nav id="logs-tabs" className="flex flex-wrap gap-2">
          {tabs.map((tab) => (
            <Link
              key={tab.id}
              id={`logs-tab-${tab.id}`}
              href={tab.href}
              className={`rounded-lg px-3.5 py-2 text-sm font-medium transition ${
                activeTab === tab.id
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800'
              }`}
            >
              <span id={`logs-tab-label-${tab.id}`}>{tab.label}</span>
            </Link>
          ))}
        </nav>

        <button
          id="logs-refresh-btn"
          type="button"
          disabled={loading}
          onClick={props.onRefresh}
          className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          {loading ? labels.loadingText : labels.refreshBtn}
        </button>
      </div>

      <section
        id="logs-filter-bar"
        className="grid grid-cols-1 gap-3 rounded-xl border border-zinc-200 bg-white p-4 shadow-sm sm:grid-cols-3 dark:border-zinc-800 dark:bg-zinc-900"
      >
        <div id="logs-filter-status-group">
          <label
            id="logs-filter-status-label"
            htmlFor="logs-filter-status-select"
            className="mb-1 block text-xs font-medium text-zinc-500 dark:text-zinc-400"
          >
            {labels.filterStatusLabel}
          </label>
          <select
            id="logs-filter-status-select"
            value={props.statusFilter}
            onChange={(e) => props.onStatusFilterChange(e.target.value)}
            className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-950"
          >
            {props.statusOptions.map((opt) => (
              <option id={`logs-status-opt-${opt.value || 'all'}`} key={opt.value || 'all'} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div id="logs-filter-search-group" className="sm:col-span-2">
          <label
            id="logs-filter-search-label"
            htmlFor="logs-filter-search-input"
            className="mb-1 block text-xs font-medium text-zinc-500 dark:text-zinc-400"
          >
            {labels.searchLabel}
          </label>
          <input
            id="logs-filter-search-input"
            type="text"
            dir="ltr"
            value={props.searchQuery}
            onChange={(e) => props.onSearchQueryChange(e.target.value)}
            placeholder={labels.searchPlaceholder}
            className="w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 font-mono text-sm dark:border-zinc-700"
          />
        </div>
      </section>

      {errorMsg && (
        <div
          id="logs-error-banner"
          className="rounded-lg border border-red-300 bg-red-50 px-4 py-2.5 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
        >
          {errorMsg}
        </div>
      )}

      {noticeMsg && (
        <div
          id="logs-notice-banner"
          className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200"
        >
          {noticeMsg}
        </div>
      )}

      {activeTab === 'events' && (
        <section
          id="logs-events-card"
          className="overflow-x-auto rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
        >
          <table id="logs-events-table" className="w-full text-start text-sm">
            <thead id="logs-events-thead" className="border-b border-zinc-200 text-xs text-zinc-500 dark:border-zinc-800">
              <tr id="logs-events-head-row">
                <th id="logs-events-th-id" className="p-3 text-start">{labels.colId}</th>
                <th id="logs-events-th-ep" className="p-3 text-start">{labels.endpointLabel}</th>
                <th id="logs-events-th-type" className="p-3 text-start">{labels.colType}</th>
                <th id="logs-events-th-sig" className="p-3 text-start">{labels.colSignature}</th>
                <th id="logs-events-th-status" className="p-3 text-start">{labels.colStatus}</th>
                <th id="logs-events-th-created" className="p-3 text-start">{labels.colCreated}</th>
              </tr>
            </thead>
            <tbody id="logs-events-tbody" className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {props.events.length === 0 ? (
                <tr id="logs-events-empty-row">
                  <td id="logs-events-empty-cell" colSpan={6} className="p-4 text-center text-zinc-500">
                    {labels.emptyList}
                  </td>
                </tr>
              ) : (
                props.events.map((ev) => (
                  <tr
                    id={`logs-event-row-${ev.id}`}
                    key={ev.id}
                    onClick={() => props.onSelectEvent(ev)}
                    className="cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800"
                  >
                    <td id={`logs-event-id-${ev.id}`} dir="ltr" className="p-3 font-mono text-xs">{ev.id.slice(0, 12)}</td>
                    <td id={`logs-event-ep-${ev.id}`} dir="ltr" className="p-3 font-mono text-xs">#{ev.endpointId}</td>
                    <td id={`logs-event-type-${ev.id}`} dir="ltr" className="p-3 font-mono text-xs">{ev.type ?? '-'}</td>
                    <td id={`logs-event-sig-${ev.id}`} dir="ltr" className="p-3 font-mono text-xs">{ev.signatureStatus}</td>
                    <td id={`logs-event-status-${ev.id}`} className="p-3 text-xs">{ev.statusLabel ?? ev.status}</td>
                    <td id={`logs-event-created-${ev.id}`} className="p-3 text-xs text-zinc-500">
                      {ev.createdAtLocal ?? ev.createdAt}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </section>
      )}

      {activeTab === 'dead-letters' && (
        <section
          id="logs-dlq-card"
          className="overflow-x-auto rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
        >
          <table id="logs-dlq-table" className="w-full text-start text-sm">
            <thead id="logs-dlq-thead" className="border-b border-zinc-200 text-xs text-zinc-500 dark:border-zinc-800">
              <tr id="logs-dlq-head-row">
                <th id="logs-dlq-th-id" className="p-3 text-start">{labels.colId}</th>
                <th id="logs-dlq-th-dest" className="p-3 text-start">{labels.destinationLabel}</th>
                <th id="logs-dlq-th-attempt" className="p-3 text-start">{labels.colAttempt}</th>
                <th id="logs-dlq-th-error" className="p-3 text-start">{labels.colError}</th>
                <th id="logs-dlq-th-status" className="p-3 text-start">{labels.colStatus}</th>
                <th id="logs-dlq-th-created" className="p-3 text-start">{labels.colCreated}</th>
                <th id="logs-dlq-th-actions" className="p-3 text-start">{labels.colActions}</th>
              </tr>
            </thead>
            <tbody id="logs-dlq-tbody" className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {props.deadLetters.length === 0 ? (
                <tr id="logs-dlq-empty-row">
                  <td id="logs-dlq-empty-cell" colSpan={7} className="p-4 text-center text-zinc-500">
                    {labels.emptyList}
                  </td>
                </tr>
              ) : (
                props.deadLetters.map((dlq) => (
                  <tr
                    id={`logs-dlq-row-${dlq.id}`}
                    key={dlq.id}
                    onClick={() => props.onSelectDlq(dlq)}
                    className="cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800"
                  >
                    <td id={`logs-dlq-id-${dlq.id}`} dir="ltr" className="p-3 font-mono text-xs">{dlq.id.slice(0, 12)}</td>
                    <td id={`logs-dlq-dest-${dlq.id}`} dir="ltr" className="p-3 font-mono text-xs">#{dlq.destinationId}</td>
                    <td id={`logs-dlq-attempts-${dlq.id}`} dir="ltr" className="p-3 font-mono text-xs">{dlq.attemptsCount}</td>
                    <td id={`logs-dlq-error-${dlq.id}`} dir="ltr" className="p-3 font-mono text-xs text-red-600 dark:text-red-400">
                      {dlq.errorClass}: {dlq.errorMessage ?? '-'}
                    </td>
                    <td id={`logs-dlq-status-${dlq.id}`} className="p-3 text-xs">{dlq.statusLabel ?? dlq.status}</td>
                    <td id={`logs-dlq-created-${dlq.id}`} className="p-3 text-xs text-zinc-500">
                      {dlq.createdAtLocal ?? dlq.createdAt}
                    </td>
                    <td id={`logs-dlq-actions-${dlq.id}`} className="flex gap-2 p-3">
                      {dlq.status === 'pending' && (
                        <button
                          id={`logs-dlq-replay-${dlq.id}`}
                          type="button"
                          disabled={loading}
                          onClick={(e) => {
                            e.stopPropagation();
                            props.onReplay(dlq);
                          }}
                          className="rounded bg-blue-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                        >
                          {labels.replayBtn}
                        </button>
                      )}
                      {dlq.status === 'pending' && (
                        <button
                          id={`logs-dlq-discard-${dlq.id}`}
                          type="button"
                          disabled={loading}
                          onClick={(e) => {
                            e.stopPropagation();
                            props.onDiscard(dlq);
                          }}
                          className="rounded border border-zinc-300 px-2.5 py-1 text-xs hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
                        >
                          {labels.discardBtn}
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </section>
      )}

      {drawerOpen && (
        <div
          id="logs-drawer-backdrop"
          className="fixed inset-0 z-40 flex justify-end bg-black/40"
          onClick={props.onCloseDrawer}
        >
          <aside
            id="logs-drawer-panel"
            className="flex h-full w-full max-w-xl flex-col overflow-y-auto border-s border-zinc-200 bg-white p-5 shadow-xl dark:border-zinc-800 dark:bg-zinc-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div id="logs-drawer-header" className="mb-4 flex items-center justify-between border-b border-zinc-200 pb-3 dark:border-zinc-800">
              <h2 id="logs-drawer-title" className="text-base font-semibold">
                {labels.detailsTitle}
              </h2>
              <button
                id="logs-drawer-close-btn"
                type="button"
                onClick={props.onCloseDrawer}
                className="rounded border border-zinc-300 px-2.5 py-1 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
              >
                {labels.closeBtn}
              </button>
            </div>

            {props.selectedDlq && (
              <div id="logs-drawer-dlq-actions" className="mb-4 flex items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-950">
                <span id="logs-drawer-dlq-error" dir="ltr" className="flex-1 font-mono text-xs text-red-600 dark:text-red-400">
                  {props.selectedDlq.errorClass}: {props.selectedDlq.errorMessage ?? '-'}
                </span>
                {props.selectedDlq.status === 'pending' && (
                  <button
                    id="logs-drawer-replay-btn"
                    type="button"
                    disabled={loading}
                    onClick={() => props.onReplay(props.selectedDlq!)}
                    className="rounded bg-blue-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    {labels.replayBtn}
                  </button>
                )}
                {props.selectedDlq.status === 'pending' && (
                  <button
                    id="logs-drawer-discard-btn"
                    type="button"
                    disabled={loading}
                    onClick={() => props.onDiscard(props.selectedDlq!)}
                    className="rounded border border-zinc-300 px-2.5 py-1 text-xs hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
                  >
                    {labels.discardBtn}
                  </button>
                )}
              </div>
            )}

            <div id="logs-drawer-body" className="space-y-4">
              <div id="logs-drawer-headers-block">
                <h3 id="logs-drawer-headers-title" className="mb-1 text-xs font-semibold text-zinc-500">
                  {labels.headersLabel}
                </h3>
                <pre
                  id="logs-drawer-headers-pre"
                  dir="ltr"
                  className="max-h-48 overflow-auto rounded-lg border border-zinc-200 bg-zinc-50 p-3 font-mono text-xs dark:border-zinc-800 dark:bg-zinc-950"
                >
                  {props.formattedHeaders}
                </pre>
              </div>

              <div id="logs-drawer-payload-block">
                <h3 id="logs-drawer-payload-title" className="mb-1 text-xs font-semibold text-zinc-500">
                  {labels.payloadLabel}
                </h3>
                <pre
                  id="logs-drawer-payload-pre"
                  dir="ltr"
                  className="max-h-60 overflow-auto rounded-lg border border-zinc-200 bg-zinc-50 p-3 font-mono text-xs dark:border-zinc-800 dark:bg-zinc-950"
                >
                  {props.formattedPayload}
                </pre>
              </div>

              <div id="logs-drawer-attempts-block">
                <h3 id="logs-drawer-attempts-title" className="mb-2 text-xs font-semibold text-zinc-500">
                  {labels.attemptsLabel}
                </h3>
                {props.selectedAttempts.length === 0 ? (
                  <p id="logs-drawer-attempts-empty" className="text-xs text-zinc-500">
                    {labels.emptyList}
                  </p>
                ) : (
                  <div id="logs-drawer-attempts-list" className="space-y-2">
                    {props.selectedAttempts.map((a) => (
                      <div
                        id={`logs-drawer-attempt-${a.id}`}
                        key={a.id}
                        className="rounded-lg border border-zinc-200 p-2.5 text-xs dark:border-zinc-800"
                      >
                        <div id={`logs-drawer-attempt-top-${a.id}`} className="flex items-center justify-between gap-2">
                          <span id={`logs-drawer-attempt-num-${a.id}`} dir="ltr" className="font-mono font-semibold">
                            #{a.attemptNumber} — HTTP {a.responseStatusCode ?? '-'}
                          </span>
                          <span id={`logs-drawer-attempt-status-${a.id}`}>{a.statusLabel ?? a.status}</span>
                        </div>
                        <div id={`logs-drawer-attempt-meta-${a.id}`} dir="ltr" className="mt-1 font-mono text-[11px] text-zinc-500">
                          {a.latencyMs ?? '-'}ms {a.errorMessage ? `| ${a.errorMessage}` : ''}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
