'use client';

import Link from 'next/link';
import type { LocaleOptionView } from '../phase1/types';

type Props = {
  dir: 'rtl' | 'ltr';
  platformTitle: string;
  title: string;
  fullNameLabel: string;
  workspaceNameLabel: string;
  emailLabel: string;
  passwordLabel: string;
  submitLabel: string;
  loadingText: string;
  haveAccountPrompt: string;
  loginLinkLabel: string;
  languageLabel: string;
  initialApiKeyNotice: string;
  copyKeyNote: string;
  revealLabel: string;
  hideLabel: string;
  goToDashboardLabel: string;
  locale: string;
  localeOptions: LocaleOptionView[];
  fullName: string;
  tenantName: string;
  email: string;
  password: string;
  loading: boolean;
  errorMsg: string | null;
  ephemeralApiKey: string | null;
  maskedApiKey: string;
  revealKey: boolean;
  onFullNameChange: (value: string) => void;
  onTenantNameChange: (value: string) => void;
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onLocaleChange: (value: string) => void;
  onToggleRevealKey: () => void;
  onSubmit: () => void;
};

export function RegisterView({
  dir,
  platformTitle,
  title,
  fullNameLabel,
  workspaceNameLabel,
  emailLabel,
  passwordLabel,
  submitLabel,
  loadingText,
  haveAccountPrompt,
  loginLinkLabel,
  languageLabel,
  initialApiKeyNotice,
  copyKeyNote,
  revealLabel,
  hideLabel,
  goToDashboardLabel,
  locale,
  localeOptions,
  fullName,
  tenantName,
  email,
  password,
  loading,
  errorMsg,
  ephemeralApiKey,
  maskedApiKey,
  revealKey,
  onFullNameChange,
  onTenantNameChange,
  onEmailChange,
  onPasswordChange,
  onLocaleChange,
  onToggleRevealKey,
  onSubmit,
}: Props) {
  return (
    <div
      id="register-page-root"
      dir={dir}
      className="flex min-h-screen items-center justify-center bg-zinc-50 px-4 py-8 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100"
    >
      <section
        id="register-card"
        className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
      >
        <div id="register-card-header" className="mb-5 flex items-start justify-between gap-3">
          <div id="register-card-titles">
            <p id="register-platform-title" className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              {platformTitle}
            </p>
            <h1 id="register-heading" className="mt-1 text-xl font-semibold text-zinc-900 dark:text-zinc-100">
              {title}
            </h1>
          </div>
          <div id="register-locale-wrap" className="shrink-0">
            <label id="register-locale-label" htmlFor="register-locale-select" className="sr-only">
              {languageLabel}
            </label>
            <select
              id="register-locale-select"
              value={locale}
              onChange={(e) => onLocaleChange(e.target.value)}
              className="rounded-lg border border-zinc-300 bg-white px-2 py-1 text-xs dark:border-zinc-700 dark:bg-zinc-950"
            >
              {localeOptions.map((opt) => (
                <option id={`register-locale-option-${opt.code}`} key={opt.code} value={opt.code}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {errorMsg && (
          <div
            id="register-error-banner"
            className="mb-4 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
          >
            {errorMsg}
          </div>
        )}

        {ephemeralApiKey ? (
          <div
            id="register-success-panel"
            className="space-y-4 rounded-lg border border-amber-300 bg-amber-50 p-4 dark:border-amber-900 dark:bg-amber-950"
          >
            <p id="register-key-notice" className="text-sm font-medium text-amber-900 dark:text-amber-200">
              {initialApiKeyNotice}
            </p>
            <p id="register-key-note" className="text-xs text-amber-800 dark:text-amber-300">
              {copyKeyNote}
            </p>
            <div id="register-key-box" className="flex items-center justify-between gap-2 rounded bg-amber-100 p-2 dark:bg-amber-900">
              <code
                id="register-key-value"
                dir="ltr"
                className="truncate font-mono text-xs text-amber-950 dark:text-amber-100"
              >
                {revealKey ? ephemeralApiKey : maskedApiKey}
              </code>
              <button
                id="register-key-toggle-btn"
                type="button"
                onClick={onToggleRevealKey}
                className="shrink-0 rounded border border-amber-400 px-2 py-0.5 text-xs font-medium text-amber-900 hover:bg-amber-200 dark:border-amber-700 dark:text-amber-100"
              >
                {revealKey ? hideLabel : revealLabel}
              </button>
            </div>
            <Link
              id="register-dashboard-link"
              href="/dashboard"
              className="block w-full rounded-lg bg-blue-600 px-4 py-2 text-center text-sm font-medium text-white hover:bg-blue-700"
            >
              <span id="register-dashboard-link-label">{goToDashboardLabel}</span>
            </Link>
          </div>
        ) : (
          <form
            id="register-form"
            onSubmit={(e) => {
              e.preventDefault();
              onSubmit();
            }}
            className="space-y-4"
          >
            <div id="register-fullname-group">
              <label
                id="register-fullname-label"
                htmlFor="register-fullname-input"
                className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400"
              >
                {fullNameLabel}
              </label>
              <input
                id="register-fullname-input"
                type="text"
                required
                value={fullName}
                onChange={(e) => onFullNameChange(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-blue-500 dark:border-zinc-700"
              />
            </div>

            <div id="register-workspace-group">
              <label
                id="register-workspace-label"
                htmlFor="register-workspace-input"
                className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400"
              >
                {workspaceNameLabel}
              </label>
              <input
                id="register-workspace-input"
                type="text"
                value={tenantName}
                onChange={(e) => onTenantNameChange(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-blue-500 dark:border-zinc-700"
              />
            </div>

            <div id="register-email-group">
              <label
                id="register-email-label"
                htmlFor="register-email-input"
                className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400"
              >
                {emailLabel}
              </label>
              <input
                id="register-email-input"
                type="email"
                required
                dir="ltr"
                value={email}
                onChange={(e) => onEmailChange(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-2 font-mono text-sm outline-none focus:border-blue-500 dark:border-zinc-700"
              />
            </div>

            <div id="register-password-group">
              <label
                id="register-password-label"
                htmlFor="register-password-input"
                className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400"
              >
                {passwordLabel}
              </label>
              <input
                id="register-password-input"
                type="password"
                required
                minLength={8}
                dir="ltr"
                value={password}
                onChange={(e) => onPasswordChange(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-2 font-mono text-sm outline-none focus:border-blue-500 dark:border-zinc-700"
              />
            </div>

            <button
              id="register-submit-btn"
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {loading ? loadingText : submitLabel}
            </button>
          </form>
        )}

        <p id="register-footer-prompt" className="mt-5 text-center text-xs text-zinc-600 dark:text-zinc-400">
          <span id="register-footer-prompt-text">{haveAccountPrompt} </span>
          <Link
            id="register-login-link"
            href="/login"
            className="font-medium text-blue-600 hover:underline dark:text-blue-400"
          >
            <span id="register-login-link-label">{loginLinkLabel}</span>
          </Link>
        </p>
      </section>
    </div>
  );
}
