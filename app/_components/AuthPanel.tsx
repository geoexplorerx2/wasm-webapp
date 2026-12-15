'use client';

import { useState } from 'react';
import { t, type SupportedLocale } from '../../i18n';

type Props = {
  locale: SupportedLocale;
  loading: boolean;
  onLogin: (input: { email: string; password: string }) => Promise<void>;
  onRegister: (input: {
    email: string;
    password: string;
    fullName: string;
    tenantName: string;
  }) => Promise<void>;
};

export function AuthPanel({ locale, loading, onLogin, onRegister }: Props) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [tenantName, setTenantName] = useState('');

  return (
    <section className="mx-auto max-w-md rounded-xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <div className="mb-4 flex gap-2 border-b border-zinc-200 pb-3 dark:border-zinc-800">
        <button
          type="button"
          onClick={() => setMode('login')}
          className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
            mode === 'login'
              ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
              : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800'
          }`}
        >
          {t('signInTitle', locale)}
        </button>
        <button
          type="button"
          onClick={() => setMode('register')}
          className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
            mode === 'register'
              ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
              : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800'
          }`}
        >
          {t('registerTitle', locale)}
        </button>
      </div>

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (mode === 'login') {
            await onLogin({ email, password });
          } else {
            await onRegister({ email, password, fullName, tenantName });
          }
        }}
        className="space-y-3"
      >
        {mode === 'register' && (
          <>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                {t('fullNameLabel', locale)}
              </label>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 text-sm dark:border-zinc-700"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                {t('workspaceNameLabel', locale)}
              </label>
              <input
                value={tenantName}
                onChange={(e) => setTenantName(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 text-sm dark:border-zinc-700"
              />
            </div>
          </>
        )}

        <div>
          <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
            {t('emailLabel', locale)}
          </label>
          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 text-sm dark:border-zinc-700"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
            {t('passwordLabel', locale)}
          </label>
          <input
            required
            minLength={8}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 text-sm dark:border-zinc-700"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {mode === 'login' ? t('signInBtn', locale) : t('registerBtn', locale)}
        </button>
      </form>
    </section>
  );
}
