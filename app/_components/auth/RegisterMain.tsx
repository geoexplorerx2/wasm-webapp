'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_LOCALE,
  DEFAULT_TIMEZONE,
  getLocaleDir,
  localizeError,
  resolveSupportedLocale,
  t,
  toIntlLocale,
  type SupportedLocale,
} from '../../../i18n';
import { ApiClientError, apiRequest } from '../../_lib/api-client';
import type { LocaleOptionView } from '../phase1/types';
import { RegisterView } from './RegisterView';

export function RegisterMain() {
  const [locale, setLocale] = useState<SupportedLocale>(DEFAULT_LOCALE);
  const [fullName, setFullName] = useState('');
  const [tenantName, setTenantName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [ephemeralApiKey, setEphemeralApiKey] = useState<string | null>(null);
  const [revealKey, setRevealKey] = useState(false);

  useEffect(() => {
    document.documentElement.lang = toIntlLocale(locale);
    document.documentElement.dir = getLocaleDir(locale);
  }, [locale]);

  const localeOptions = useMemo<LocaleOptionView[]>(
    () => [
      { code: 'en_US', label: t('localeEn', locale) },
      { code: 'fa_IR', label: t('localeFa', locale) },
      { code: 'ar_SA', label: t('localeAr', locale) },
      { code: 'tr_TR', label: t('localeTr', locale) },
    ],
    [locale],
  );

  const maskedApiKey = ephemeralApiKey ? `${ephemeralApiKey.slice(0, 12)}${'•'.repeat(20)}` : '';

  const handleSubmit = () => {
    setLoading(true);
    setErrorMsg(null);
    void apiRequest<{ initialApiKey: string }>('/api/auth/register', {
      apiKey: '',
      locale,
      timezone: DEFAULT_TIMEZONE,
      method: 'POST',
      body: { fullName, tenantName, email, password, locale, timezone: DEFAULT_TIMEZONE, region: 'US' },
    })
      .then((data) => {
        setEphemeralApiKey(data.initialApiKey);
        setRevealKey(false);
      })
      .catch((err: unknown) => {
        if (err instanceof ApiClientError) {
          setErrorMsg(`${err.code}: ${err.message}`);
        } else {
          setErrorMsg(localizeError('INTERNAL', 'Internal server error', locale));
        }
      })
      .finally(() => {
        setLoading(false);
      });
  };

  return (
    <RegisterView
      dir={getLocaleDir(locale)}
      platformTitle={t('platformTitle', locale)}
      title={t('registerTitle', locale)}
      fullNameLabel={t('fullNameLabel', locale)}
      workspaceNameLabel={t('workspaceNameLabel', locale)}
      emailLabel={t('emailLabel', locale)}
      passwordLabel={t('passwordLabel', locale)}
      submitLabel={t('registerBtn', locale)}
      loadingText={t('loadingText', locale)}
      haveAccountPrompt={t('haveAccountPrompt', locale)}
      loginLinkLabel={t('signInTitle', locale)}
      languageLabel={t('languageLabel', locale)}
      initialApiKeyNotice={t('initialApiKeyNotice', locale)}
      copyKeyNote={t('copyKeyNote', locale)}
      revealLabel={t('revealBtn', locale)}
      hideLabel={t('hideBtn', locale)}
      goToDashboardLabel={t('goToDashboardBtn', locale)}
      locale={locale}
      localeOptions={localeOptions}
      fullName={fullName}
      tenantName={tenantName}
      email={email}
      password={password}
      loading={loading}
      errorMsg={errorMsg}
      ephemeralApiKey={ephemeralApiKey}
      maskedApiKey={maskedApiKey}
      revealKey={revealKey}
      onFullNameChange={setFullName}
      onTenantNameChange={setTenantName}
      onEmailChange={setEmail}
      onPasswordChange={setPassword}
      onLocaleChange={(next) => setLocale(resolveSupportedLocale(next))}
      onToggleRevealKey={() => setRevealKey((v) => !v)}
      onSubmit={handleSubmit}
    />
  );
}
