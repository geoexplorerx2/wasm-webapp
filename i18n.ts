import { ar_SA } from './i18n/locales/ar_SA';
import { en_US } from './i18n/locales/en_US';
import { fa_IR } from './i18n/locales/fa_IR';
import { tr_TR } from './i18n/locales/tr_TR';
import type { LocaleDictionary } from './i18n/types';

export type { LocaleDictionary };

export const SUPPORTED_LOCALES = ['en_US', 'fa_IR', 'ar_SA', 'tr_TR'] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

export const DEFAULT_LOCALE: SupportedLocale = 'en_US';
export const DEFAULT_TIMEZONE = 'UTC';

export function getLocaleDir(locale?: string | null): 'rtl' | 'ltr' {
  const resolved = resolveSupportedLocale(locale);
  return resolved === 'fa_IR' || resolved === 'ar_SA' ? 'rtl' : 'ltr';
}

export const DICTIONARIES: Record<SupportedLocale, LocaleDictionary> = {
  en_US,
  fa_IR,
  ar_SA,
  tr_TR,
};

export function resolveSupportedLocale(input?: string | null): SupportedLocale {
  if (!input || !input.trim()) return DEFAULT_LOCALE;
  const norm = input.trim().replace(/-/g, '_').toLowerCase();
  if (norm === 'fa' || norm.startsWith('fa_')) return 'fa_IR';
  if (norm === 'ar' || norm.startsWith('ar_')) return 'ar_SA';
  if (norm === 'tr' || norm.startsWith('tr_')) return 'tr_TR';
  if (norm === 'en' || norm.startsWith('en_')) return 'en_US';
  return DEFAULT_LOCALE;
}

export function parseAcceptLanguage(header?: string | null): SupportedLocale | null {
  if (!header || !header.trim()) return null;
  const candidates = header
    .split(',')
    .map((part) => {
      const [tagPart, ...params] = part.trim().split(';');
      const qParam = params.find((p) => p.trim().startsWith('q='));
      const q = qParam ? Number.parseFloat(qParam.trim().slice(2)) : 1;
      return { tag: tagPart.trim(), q: Number.isFinite(q) ? q : 0 };
    })
    .filter((c) => c.tag.length > 0 && c.q > 0)
    .sort((a, b) => b.q - a.q);

  for (const { tag } of candidates) {
    const norm = tag.replace(/-/g, '_').toLowerCase();
    if (norm === 'fa' || norm.startsWith('fa_')) return 'fa_IR';
    if (norm === 'ar' || norm.startsWith('ar_')) return 'ar_SA';
    if (norm === 'tr' || norm.startsWith('tr_')) return 'tr_TR';
    if (norm === 'en' || norm.startsWith('en_')) return 'en_US';
  }
  return null;
}

export function toIntlLocale(locale?: string | null): string {
  const raw = locale?.trim() ? locale.trim().replace(/_/g, '-') : 'en-US';
  try {
    return Intl.getCanonicalLocales(raw)[0] ?? 'en-US';
  } catch {
    return 'en-US';
  }
}

export function isValidTimezone(timezone: string): boolean {
  if (!timezone || !timezone.trim()) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timezone.trim() });
    return true;
  } catch {
    return false;
  }
}

export function normalizeTimezone(timezone?: string | null): string {
  if (!timezone || !timezone.trim()) return DEFAULT_TIMEZONE;
  return isValidTimezone(timezone) ? timezone.trim() : DEFAULT_TIMEZONE;
}

export function parseUtc6(utc6: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?$/.exec(utc6.trim());
  if (!m) {
    const d = new Date(utc6);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const ms = m[7] ? Number(m[7].slice(0, 3).padEnd(3, '0')) : 0;
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6]), ms));
}

export function formatTimestamp(
  utc6: string | null | undefined,
  locale?: string | null,
  timezone?: string | null,
): string | null {
  if (!utc6) return null;
  const date = parseUtc6(utc6);
  if (!date) return utc6;
  return new Intl.DateTimeFormat(toIntlLocale(locale), {
    timeZone: normalizeTimezone(timezone),
    dateStyle: 'medium',
    timeStyle: 'medium',
  }).format(date);
}

export function t(key: string, locale?: string | null): string {
  const loc = resolveSupportedLocale(locale);
  const dict = DICTIONARIES[loc];
  const fallback = DICTIONARIES[DEFAULT_LOCALE];
  return (
    dict.labels[key] ??
    dict.statuses[key] ??
    dict.errors[key] ??
    fallback.labels[key] ??
    fallback.statuses[key] ??
    fallback.errors[key] ??
    key
  );
}

export function localizeError(code: string, fallbackMessage: string, locale?: string | null): string {
  const loc = resolveSupportedLocale(locale);
  if (loc === DEFAULT_LOCALE) return fallbackMessage;
  return DICTIONARIES[loc].errors[code] ?? fallbackMessage;
}

export function localizeStatus(status: string, locale?: string | null): string {
  const loc = resolveSupportedLocale(locale);
  return DICTIONARIES[loc].statuses[status] ?? DICTIONARIES[DEFAULT_LOCALE].statuses[status] ?? status;
}
