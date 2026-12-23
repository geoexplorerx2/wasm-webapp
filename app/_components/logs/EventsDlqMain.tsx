'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { localizeError, localizeStatus, t } from '../../../i18n';
import { ApiClientError, apiRequest } from '../../_lib/api-client';
import type { AttemptView, DeadLetterView, EventView } from '../phase1/types';
import { useWorkspace } from '../phase1/WorkspaceContext';
import { EventsDlqView, type LogTab } from './EventsDlqView';

const EVENT_STATUSES = ['received', 'queued', 'delivering', 'delivered', 'partial', 'failed', 'dead_letter', 'replayed'];
const DLQ_STATUSES = ['pending', 'replayed', 'discarded'];

export function EventsDlqMain({ initialTab }: { initialTab: LogTab }) {
  const { locale, timezone, isAuthenticated } = useWorkspace();
  const [events, setEvents] = useState<EventView[]>([]);
  const [deadLetters, setDeadLetters] = useState<DeadLetterView[]>([]);
  const [selectedEvent, setSelectedEvent] = useState<EventView | null>(null);
  const [selectedDlq, setSelectedDlq] = useState<DeadLetterView | null>(null);
  const [selectedAttempts, setSelectedAttempts] = useState<AttemptView[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    setErrorMsg(null);
    const opts = { apiKey: '', locale, timezone };
    try {
      const [evRes, dlqRes] = await Promise.all([
        apiRequest<{ items: EventView[] }>('/api/events', {
          ...opts,
          query: {
            limit: 50,
            status: initialTab === 'events' && statusFilter ? statusFilter : undefined,
          },
        }),
        apiRequest<{ items: DeadLetterView[] }>('/api/dead-letters', {
          ...opts,
          query: {
            limit: 50,
            status: initialTab === 'dead-letters' && statusFilter ? statusFilter : undefined,
          },
        }),
      ]);
      setEvents(evRes.items);
      setDeadLetters(dlqRes.items);
    } catch (err) {
      if (err instanceof ApiClientError) setErrorMsg(`${err.code}: ${err.message}`);
      else setErrorMsg(localizeError('INTERNAL', 'Internal server error', locale));
    } finally {
      setLoading(false);
    }
  }, [initialTab, isAuthenticated, locale, statusFilter, timezone]);

  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    const opts = { apiKey: '', locale, timezone };
    Promise.all([
      apiRequest<{ items: EventView[] }>('/api/events', {
        ...opts,
        query: {
          limit: 50,
          status: initialTab === 'events' && statusFilter ? statusFilter : undefined,
        },
      }),
      apiRequest<{ items: DeadLetterView[] }>('/api/dead-letters', {
        ...opts,
        query: {
          limit: 50,
          status: initialTab === 'dead-letters' && statusFilter ? statusFilter : undefined,
        },
      }),
    ])
      .then(([evRes, dlqRes]) => {
        if (cancelled) return;
        setErrorMsg(null);
        setEvents(evRes.items);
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
  }, [initialTab, isAuthenticated, locale, statusFilter, timezone]);

  const loadAttemptsForEvent = useCallback(
    async (eventId: string) => {
      try {
        const res = await apiRequest<{ items: AttemptView[] }>('/api/delivery-attempts', {
          apiKey: '',
          locale,
          timezone,
          query: { eventId, limit: 25 },
        });
        setSelectedAttempts(res.items);
      } catch {
        setSelectedAttempts([]);
      }
    },
    [locale, timezone],
  );

  const handleSelectEvent = (ev: EventView) => {
    setSelectedEvent(ev);
    setSelectedDlq(null);
    void loadAttemptsForEvent(ev.id);
  };

  const handleSelectDlq = (dlq: DeadLetterView) => {
    setSelectedDlq(dlq);
    const matchingEvent = events.find((e) => e.id === dlq.eventId) ?? null;
    setSelectedEvent(matchingEvent);
    void loadAttemptsForEvent(dlq.eventId);
  };

  const handleReplay = (dlq: DeadLetterView) => {
    const matchingEvent = events.find((e) => e.id === dlq.eventId);
    setLoading(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    void apiRequest(`/api/dead-letters/${dlq.id}/replay`, {
      apiKey: '',
      locale,
      timezone,
      method: 'POST',
      query: {
        createdAt: dlq.createdAt,
        eventCreatedAt: matchingEvent?.createdAt,
      },
    })
      .then(async () => {
        setNoticeMsg(t('replayedNotice', locale));
        setSelectedDlq(null);
        await loadData();
      })
      .catch((err: unknown) => {
        if (err instanceof ApiClientError) setErrorMsg(`${err.code}: ${err.message}`);
        else setErrorMsg(localizeError('INTERNAL', 'Internal server error', locale));
      })
      .finally(() => setLoading(false));
  };

  const handleDiscard = (dlq: DeadLetterView) => {
    setLoading(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    void apiRequest(`/api/dead-letters/${dlq.id}/discard`, {
      apiKey: '',
      locale,
      timezone,
      method: 'POST',
      query: { createdAt: dlq.createdAt },
    })
      .then(async () => {
        setNoticeMsg(t('discardedNotice', locale));
        setSelectedDlq(null);
        await loadData();
      })
      .catch((err: unknown) => {
        if (err instanceof ApiClientError) setErrorMsg(`${err.code}: ${err.message}`);
        else setErrorMsg(localizeError('INTERNAL', 'Internal server error', locale));
      })
      .finally(() => setLoading(false));
  };

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return events;
    return events.filter(
      (ev) => ev.id.toLowerCase().includes(q) || (ev.type ?? '').toLowerCase().includes(q),
    );
  }, [events, searchQuery]);

  const filteredDlq = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return deadLetters;
    return deadLetters.filter(
      (d) =>
        d.id.toLowerCase().includes(q) ||
        d.eventId.toLowerCase().includes(q) ||
        d.errorClass.toLowerCase().includes(q),
    );
  }, [deadLetters, searchQuery]);

  const tabs = useMemo(
    () => [
      { id: 'events' as const, href: '/events', label: t('navEvents', locale) },
      { id: 'dead-letters' as const, href: '/dead-letters', label: t('navDeadLetters', locale) },
    ],
    [locale],
  );

  const statusOptions = useMemo(() => {
    const keys = initialTab === 'events' ? EVENT_STATUSES : DLQ_STATUSES;
    return [
      { value: '', label: t('allStatuses', locale) },
      ...keys.map((k) => ({ value: k, label: localizeStatus(k, locale) })),
    ];
  }, [initialTab, locale]);

  const labels = useMemo(
    () => ({
      refreshBtn: t('refreshBtn', locale),
      loadingText: t('loadingText', locale),
      filterStatusLabel: t('filterStatusLabel', locale),
      searchLabel: t('searchLabel', locale),
      searchPlaceholder: t('searchPlaceholder', locale),
      colId: t('colId', locale),
      colType: t('colType', locale),
      colSignature: t('colSignature', locale),
      colStatus: t('colStatus', locale),
      colCreated: t('colCreated', locale),
      colAttempt: t('colAttempt', locale),
      colError: t('colError', locale),
      colActions: t('colActions', locale),
      endpointLabel: t('endpointLabel', locale),
      destinationLabel: t('destinationLabel', locale),
      emptyList: t('emptyList', locale),
      replayBtn: t('replayBtn', locale),
      discardBtn: t('discardBtn', locale),
      detailsTitle: t('detailsTitle', locale),
      closeBtn: t('closeBtn', locale),
      headersLabel: t('headersLabel', locale),
      payloadLabel: t('payloadLabel', locale),
      attemptsLabel: t('attemptsLabel', locale),
    }),
    [locale],
  );

  const formattedHeaders = selectedEvent?.headers
    ? JSON.stringify(selectedEvent.headers, null, 2)
    : '{}';

  let formattedPayload = 'null';
  if (selectedEvent?.payload) {
    try {
      formattedPayload = JSON.stringify(JSON.parse(selectedEvent.payload), null, 2);
    } catch {
      formattedPayload = selectedEvent.payload;
    }
  }

  return (
    <EventsDlqView
      activeTab={initialTab}
      tabs={tabs}
      labels={labels}
      statusOptions={statusOptions}
      statusFilter={statusFilter}
      searchQuery={searchQuery}
      loading={loading}
      errorMsg={errorMsg}
      noticeMsg={noticeMsg}
      events={filteredEvents}
      deadLetters={filteredDlq}
      selectedEvent={selectedEvent}
      selectedDlq={selectedDlq}
      selectedAttempts={selectedAttempts}
      formattedHeaders={formattedHeaders}
      formattedPayload={formattedPayload}
      onStatusFilterChange={setStatusFilter}
      onSearchQueryChange={setSearchQuery}
      onRefresh={() => void loadData()}
      onSelectEvent={handleSelectEvent}
      onSelectDlq={handleSelectDlq}
      onCloseDrawer={() => {
        setSelectedEvent(null);
        setSelectedDlq(null);
        setSelectedAttempts([]);
      }}
      onReplay={handleReplay}
      onDiscard={handleDiscard}
    />
  );
}
