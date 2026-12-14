'use client';

import { formatTimestamp, localizeStatus, t, type SupportedLocale } from '../../i18n';

export type EventLogItem = {
  id: string;
  endpointId: number;
  type: string | null;
  signatureStatus: string;
  status: string;
  statusLabel?: string;
  createdAt: string;
  createdAtLocal?: string | null;
};

export type AttemptLogItem = {
  id: string;
  eventId: string;
  destinationId: number;
  attemptNumber: number;
  status: string;
  statusLabel?: string;
  responseStatusCode: number | null;
  latencyMs: number | null;
  errorMessage: string | null;
  createdAt: string;
  createdAtLocal?: string | null;
};

export type DeadLetterLogItem = {
  id: string;
  eventId: string;
  destinationId: number;
  attemptsCount: number;
  errorClass: string;
  errorMessage: string | null;
  status: string;
  statusLabel?: string;
  createdAt: string;
  createdAtLocal?: string | null;
};

type Props = {
  mode: 'logs' | 'dlq';
  locale: SupportedLocale;
  timezone: string;
  loading: boolean;
  events: EventLogItem[];
  attempts: AttemptLogItem[];
  deadLetters: DeadLetterLogItem[];
  onReplay: (id: string) => Promise<void>;
  onDiscard: (id: string) => Promise<void>;
};

export function LogsAndDlqPanel({
  mode,
  locale,
  timezone,
  loading,
  events,
  attempts,
  deadLetters,
  onReplay,
  onDiscard,
}: Props) {
  if (mode === 'dlq') {
    return (
      <section className="overflow-x-auto rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <table className="w-full text-start text-sm">
          <thead className="border-b border-zinc-200 text-xs text-zinc-500 dark:border-zinc-800">
            <tr>
              <th className="p-3 text-start">{t('colId', locale)}</th>
              <th className="p-3 text-start">{t('destinationLabel', locale)}</th>
              <th className="p-3 text-start">{t('colAttempt', locale)}</th>
              <th className="p-3 text-start">{t('colError', locale)}</th>
              <th className="p-3 text-start">{t('colStatus', locale)}</th>
              <th className="p-3 text-start">{t('colCreated', locale)}</th>
              <th className="p-3 text-start">{t('colActions', locale)}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {deadLetters.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-4 text-center text-zinc-500">
                  {t('emptyList', locale)}
                </td>
              </tr>
            ) : (
              deadLetters.map((d) => (
                <tr key={d.id}>
                  <td className="p-3 font-mono text-xs">{d.id.slice(0, 12)}</td>
                  <td className="p-3 font-mono text-xs">{d.destinationId}</td>
                  <td className="p-3 font-mono text-xs">{d.attemptsCount}</td>
                  <td className="p-3 text-xs text-red-600 dark:text-red-400">
                    {d.errorClass}: {d.errorMessage ?? '-'}
                  </td>
                  <td className="p-3">{d.statusLabel ?? localizeStatus(d.status, locale)}</td>
                  <td className="p-3 text-xs text-zinc-500">
                    {d.createdAtLocal ?? formatTimestamp(d.createdAt, locale, timezone)}
                  </td>
                  <td className="flex gap-2 p-3">
                    {d.status === 'pending' && (
                      <>
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() => void onReplay(d.id)}
                          className="rounded bg-blue-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                        >
                          {t('replayBtn', locale)}
                        </button>
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() => void onDiscard(d.id)}
                          className="rounded border border-zinc-300 px-2.5 py-1 text-xs hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
                        >
                          {t('discardBtn', locale)}
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <section className="overflow-x-auto rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <table className="w-full text-start text-sm">
          <thead className="border-b border-zinc-200 text-xs text-zinc-500 dark:border-zinc-800">
            <tr>
              <th className="p-3 text-start">{t('colId', locale)}</th>
              <th className="p-3 text-start">{t('endpointLabel', locale)}</th>
              <th className="p-3 text-start">{t('colType', locale)}</th>
              <th className="p-3 text-start">{t('colSignature', locale)}</th>
              <th className="p-3 text-start">{t('colStatus', locale)}</th>
              <th className="p-3 text-start">{t('colCreated', locale)}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {events.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-4 text-center text-zinc-500">
                  {t('emptyList', locale)}
                </td>
              </tr>
            ) : (
              events.map((ev) => (
                <tr key={ev.id}>
                  <td className="p-3 font-mono text-xs">{ev.id.slice(0, 12)}</td>
                  <td className="p-3 font-mono text-xs">{ev.endpointId}</td>
                  <td className="p-3 font-mono text-xs">{ev.type ?? '-'}</td>
                  <td className="p-3 text-xs">{ev.signatureStatus}</td>
                  <td className="p-3">{ev.statusLabel ?? localizeStatus(ev.status, locale)}</td>
                  <td className="p-3 text-xs text-zinc-500">
                    {ev.createdAtLocal ?? formatTimestamp(ev.createdAt, locale, timezone)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>

      <section className="overflow-x-auto rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <table className="w-full text-start text-sm">
          <thead className="border-b border-zinc-200 text-xs text-zinc-500 dark:border-zinc-800">
            <tr>
              <th className="p-3 text-start">{t('colId', locale)}</th>
              <th className="p-3 text-start">{t('destinationLabel', locale)}</th>
              <th className="p-3 text-start">{t('colAttempt', locale)}</th>
              <th className="p-3 text-start">{t('colStatus', locale)}</th>
              <th className="p-3 text-start">{t('colLatency', locale)}</th>
              <th className="p-3 text-start">{t('colError', locale)}</th>
              <th className="p-3 text-start">{t('colCreated', locale)}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {attempts.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-4 text-center text-zinc-500">
                  {t('emptyList', locale)}
                </td>
              </tr>
            ) : (
              attempts.map((a) => (
                <tr key={a.id}>
                  <td className="p-3 font-mono text-xs">{a.id.slice(0, 12)}</td>
                  <td className="p-3 font-mono text-xs">{a.destinationId}</td>
                  <td className="p-3 font-mono text-xs">#{a.attemptNumber}</td>
                  <td className="p-3">{a.statusLabel ?? localizeStatus(a.status, locale)}</td>
                  <td className="p-3 font-mono text-xs">{a.latencyMs ?? '-'}</td>
                  <td className="p-3 text-xs text-red-600 dark:text-red-400">{a.errorMessage ?? '-'}</td>
                  <td className="p-3 text-xs text-zinc-500">
                    {a.createdAtLocal ?? formatTimestamp(a.createdAt, locale, timezone)}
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
