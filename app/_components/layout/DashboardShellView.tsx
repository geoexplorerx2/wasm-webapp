'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { SidebarView, type SidebarViewProps } from './SidebarView';
import { TopbarView, type TopbarViewProps } from './TopbarView';

type Props = {
  dir: 'rtl' | 'ltr';
  authChecked: boolean;
  isAuthenticated: boolean;
  loadingText: string;
  unauthenticatedTitle: string;
  unauthenticatedSubtitle: string;
  signInLabel: string;
  registerLabel: string;
  sidebar: SidebarViewProps;
  topbar: TopbarViewProps;
  children: ReactNode;
};

export function DashboardShellView({
  dir,
  authChecked,
  isAuthenticated,
  loadingText,
  unauthenticatedTitle,
  unauthenticatedSubtitle,
  signInLabel,
  registerLabel,
  sidebar,
  topbar,
  children,
}: Props) {
  return (
    <div
      id="dashboard-shell-root"
      dir={dir}
      className="flex min-h-screen flex-col bg-zinc-50 text-zinc-900 lg:flex-row dark:bg-zinc-950 dark:text-zinc-100"
    >
      <SidebarView {...sidebar} />

      <div id="dashboard-shell-content-col" className="flex min-w-0 flex-1 flex-col">
        <TopbarView {...topbar} />

        <main id="dashboard-shell-main" className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">
          {!authChecked ? (
            <div
              id="dashboard-shell-loading"
              className="rounded-xl border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
            >
              {loadingText}
            </div>
          ) : !isAuthenticated ? (
            <section
              id="dashboard-shell-unauth"
              className="mx-auto max-w-lg rounded-xl border border-zinc-200 bg-white p-8 text-center shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
            >
              <h1
                id="dashboard-shell-unauth-title"
                className="text-lg font-semibold text-zinc-900 dark:text-zinc-100"
              >
                {unauthenticatedTitle}
              </h1>
              <p
                id="dashboard-shell-unauth-subtitle"
                className="mt-2 text-sm text-zinc-600 dark:text-zinc-400"
              >
                {unauthenticatedSubtitle}
              </p>
              <div id="dashboard-shell-unauth-actions" className="mt-5 flex justify-center gap-3">
                <Link
                  id="dashboard-shell-login-link"
                  href="/login"
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
                >
                  <span id="dashboard-shell-login-label">{signInLabel}</span>
                </Link>
                <Link
                  id="dashboard-shell-register-link"
                  href="/register"
                  className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  <span id="dashboard-shell-register-label">{registerLabel}</span>
                </Link>
              </div>
            </section>
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  );
}
