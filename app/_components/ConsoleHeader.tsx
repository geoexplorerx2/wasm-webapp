'use client';

import { SUPPORTED_LOCALES, t, type SupportedLocale } from '../../i18n';

const LOCALE_LABEL_KEY: Record<SupportedLocale, string> = {
  en_US: 'localeEn',
  fa_IR: 'localeFa',
  ar_SA: 'localeAr',
  tr_TR: 'localeTr',
};

const TIMEZONE_OPTIONS = ['UTC', 'Asia/Tehran', 'Europe/Istanbul', 'Europe/Berlin', 'America/New_York'];
const REGION_OPTIONS = ['US', 'IR', 'TR', 'EU', 'GB'];

export type SessionUserView = {
  id: number;
  email: string;
  fullName: string;
  role: string;
  tenantId: number;
};

type Props = {
  locale: SupportedLocale;
  timezone: string;
  region: string;
  apiKeyInput: string;
  authMode: 'session' | 'api_key';
  sessionUser: SessionUserView | null;
  connected: boolean;
  loading: boolean;
  onLocaleChange: (next: SupportedLocale) => void;
  onTimezoneChange: (next: string) => void;
  onRegionChange: (next: string) => void;
  onApiKeyInputChange: (next: string) => void;
  onAuthModeChange: (mode: 'session' | 'api_key') => void;
  onConnect: () => void;
  onDisconnect: () => void;
  onLogout: () => void;
  onSaveLocalization: () => void;
  onRefresh: () => void;
  onSeedDemo?: () => void;
};

export function ConsoleHeader({
  locale,
  timezone,
  region,
  apiKeyInput,
  authMode,
  sessionUser,
  connected,
  loading,
  onLocaleChange,
  onTimezoneChange,
  onRegionChange,
  onApiKeyInputChange,
  onAuthModeChange,
  onConnect,
  onDisconnect,
  onLogout,
  onSaveLocalization,
  onRefresh,
  onSeedDemo,
}: Props) {
  return (
    <header className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-zinc-900 dark:text-zinc-100">
            {t('platformTitle', locale)}
          </h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            {t('platformSubtitle', locale)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {process.env.NODE_ENV !== 'production' && onSeedDemo && (
            <button
              type="button"
              disabled={loading}
              onClick={onSeedDemo}
              className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {t('seedDemoBtn', locale)}
            </button>
          )}
          <a
            href="/api/docs"
            target="_blank"
            rel="noreferrer"
            className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            {t('swaggerLink', locale)}
          </a>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-12">
        <div className="md:col-span-4">
          <div className="mb-1 flex items-center justify-between gap-2">
            <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
              {authMode === 'api_key' ? t('apiKeyLabel', locale) : t('sessionModeBtn', locale)}
            </label>
            <button
              type="button"
              onClick={() => onAuthModeChange(authMode === 'session' ? 'api_key' : 'session')}
              className="text-xs text-blue-600 hover:underline dark:text-blue-400"
            >
              {authMode === 'session' ? t('apiKeyModeBtn', locale) : t('sessionModeBtn', locale)}
            </button>
          </div>
          {authMode === 'api_key' ? (
            <div className="flex gap-2">
              <input
                type="password"
                value={apiKeyInput}
                onChange={(e) => onApiKeyInputChange(e.target.value)}
                placeholder={t('apiKeyPlaceholder', locale)}
                className="w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 text-sm outline-none focus:border-blue-500 dark:border-zinc-700"
              />
              <button
                type="button"
                onClick={onConnect}
                className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700"
              >
                {t('connectBtn', locale)}
              </button>
              {connected && (
                <button
                  type="button"
                  onClick={onDisconnect}
                  className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                >
                  {t('disconnectBtn', locale)}
                </button>
              )}
            </div>
          ) : sessionUser ? (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs dark:border-zinc-700">
              <span className="truncate">
                {t('signedInAs', locale)} <strong>{sessionUser.fullName}</strong> ({sessionUser.email})
              </span>
              <button
                type="button"
                onClick={onLogout}
                className="shrink-0 rounded border border-zinc-300 px-2 py-0.5 font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
              >
                {t('logoutBtn', locale)}
              </button>
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-zinc-300 px-3 py-1.5 text-xs text-zinc-500 dark:border-zinc-700">
              {t('signInTitle', locale)} / {t('registerTitle', locale)}
            </div>
          )}
        </div>

        <div className="md:col-span-3">
          <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
            {t('localeLabel', locale)}
          </label>
          <select
            value={locale}
            onChange={(e) => onLocaleChange(e.target.value as SupportedLocale)}
            className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-900"
          >
            {SUPPORTED_LOCALES.map((loc) => (
              <option key={loc} value={loc}>
                {t(LOCALE_LABEL_KEY[loc], locale)}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
            {t('timezoneLabel', locale)}
          </label>
          <select
            value={timezone}
            onChange={(e) => onTimezoneChange(e.target.value)}
            className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-900"
          >
            {TIMEZONE_OPTIONS.map((tz) => (
              <option key={tz} value={tz}>
                {tz}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-1">
          <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
            {t('regionLabel', locale)}
          </label>
          <select
            value={region}
            onChange={(e) => onRegionChange(e.target.value)}
            className="w-full rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-900"
          >
            {REGION_OPTIONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-end gap-2 md:col-span-2">
          <button
            type="button"
            disabled={!connected || loading}
            onClick={onSaveLocalization}
            className="w-full rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs font-medium hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            {t('saveSettingsBtn', locale)}
          </button>
          <button
            type="button"
            disabled={!connected || loading}
            onClick={onRefresh}
            className="rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs font-medium hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
          >
            {t('refreshBtn', locale)}
          </button>
        </div>
      </div>
    </header>
  );
}
