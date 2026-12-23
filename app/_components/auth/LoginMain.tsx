'use client';

import { useRouter } from 'next/navigation';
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
import { LoginView } from './LoginView';

export function LoginMain() {
  const router = useRouter();
  const [locale, setLocale] = useState<SupportedLocale>(DEFAULT_LOCALE);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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

  const handleSubmit = () => {
    setLoading(true);
    setErrorMsg(null);
    void apiRequest('/api/auth/login', {
      apiKey: '',
      locale,
      timezone: DEFAULT_TIMEZONE,
      method: 'POST',
      body: { email, password },
    })
      .then(() => {
        router.push('/dashboard');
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
    <LoginView
      dir={getLocaleDir(locale)}
      platformTitle={t('platformTitle', locale)}
      title={t('signInTitle', locale)}
      emailLabel={t('emailLabel', locale)}
      passwordLabel={t('passwordLabel', locale)}
      submitLabel={t('signInBtn', locale)}
      loadingText={t('loadingText', locale)}
      noAccountPrompt={t('noAccountPrompt', locale)}
      registerLinkLabel={t('registerTitle', locale)}
      languageLabel={t('languageLabel', locale)}
      locale={locale}
      localeOptions={localeOptions}
      email={email}
      password={password}
      loading={loading}
      errorMsg={errorMsg}
      onEmailChange={setEmail}
      onPasswordChange={setPassword}
      onLocaleChange={(next) => setLocale(resolveSupportedLocale(next))}
      onSubmit={handleSubmit}
    />
  );
}
