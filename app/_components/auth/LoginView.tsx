'use client';

import Link from 'next/link';
import type { LocaleOptionView } from '../phase1/types';

type Props = {
  dir: 'rtl' | 'ltr';
  platformTitle: string;
  title: string;
  emailLabel: string;
  passwordLabel: string;
  submitLabel: string;
  loadingText: string;
  noAccountPrompt: string;
  registerLinkLabel: string;
  languageLabel: string;
  locale: string;
  localeOptions: LocaleOptionView[];
  email: string;
  password: string;
  loading: boolean;
  errorMsg: string | null;
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onLocaleChange: (value: string) => void;
  onSubmit: () => void;
};

export function LoginView({
  dir,
  platformTitle,
  title,
  emailLabel,
  passwordLabel,
  submitLabel,
  loadingText,
  noAccountPrompt,
  registerLinkLabel,
  languageLabel,
  locale,
  localeOptions,
  email,
  password,
  loading,
  errorMsg,
  onEmailChange,
  onPasswordChange,
  onLocaleChange,
  onSubmit,
}: Props) {
  return (
    <div
      id="login-page-root"
      dir={dir}
      className="flex min-h-screen items-center justify-center bg-zinc-50 px-4 py-8 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100"
    >
      <section
        id="login-card"
        className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
      >
        <div id="login-card-header" className="mb-5 flex items-start justify-between gap-3">
          <div id="login-card-titles">
            <p id="login-platform-title" className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              {platformTitle}
            </p>
            <h1 id="login-heading" className="mt-1 text-xl font-semibold text-zinc-900 dark:text-zinc-100">
              {title}
            </h1>
          </div>
          <div id="login-locale-wrap" className="shrink-0">
            <label id="login-locale-label" htmlFor="login-locale-select" className="sr-only">
              {languageLabel}
            </label>
            <select
              id="login-locale-select"
              value={locale}
              onChange={(e) => onLocaleChange(e.target.value)}
              className="rounded-lg border border-zinc-300 bg-white px-2 py-1 text-xs dark:border-zinc-700 dark:bg-zinc-950"
            >
              {localeOptions.map((opt) => (
                <option id={`login-locale-option-${opt.code}`} key={opt.code} value={opt.code}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {errorMsg && (
          <div
            id="login-error-banner"
            className="mb-4 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
          >
            {errorMsg}
          </div>
        )}

        <form
          id="login-form"
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit();
          }}
          className="space-y-4"
        >
          <div id="login-email-group">
            <label
              id="login-email-label"
              htmlFor="login-email-input"
              className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              {emailLabel}
            </label>
            <input
              id="login-email-input"
              type="email"
              required
              dir="ltr"
              value={email}
              onChange={(e) => onEmailChange(e.target.value)}
              className="w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-2 font-mono text-sm outline-none focus:border-blue-500 dark:border-zinc-700"
            />
          </div>

          <div id="login-password-group">
            <label
              id="login-password-label"
              htmlFor="login-password-input"
              className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400"
            >
              {passwordLabel}
            </label>
            <input
              id="login-password-input"
              type="password"
              required
              dir="ltr"
              value={password}
              onChange={(e) => onPasswordChange(e.target.value)}
              className="w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-2 font-mono text-sm outline-none focus:border-blue-500 dark:border-zinc-700"
            />
          </div>

          <button
            id="login-submit-btn"
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {loading ? loadingText : submitLabel}
          </button>
        </form>

        <p id="login-footer-prompt" className="mt-5 text-center text-xs text-zinc-600 dark:text-zinc-400">
          <span id="login-footer-prompt-text">{noAccountPrompt} </span>
          <Link
            id="login-register-link"
            href="/register"
            className="font-medium text-blue-600 hover:underline dark:text-blue-400"
          >
            <span id="login-register-link-label">{registerLinkLabel}</span>
          </Link>
        </p>
      </section>
    </div>
  );
}
