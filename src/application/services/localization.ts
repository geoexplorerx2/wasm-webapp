import {
  DEFAULT_LOCALE,
  DEFAULT_TIMEZONE,
  formatTimestamp,
  isValidTimezone,
  localizeError,
  localizeStatus,
  normalizeTimezone,
  parseAcceptLanguage,
  resolveSupportedLocale,
  t,
  toIntlLocale,
} from '../../../i18n';

export {
  DEFAULT_LOCALE,
  DEFAULT_TIMEZONE,
  formatTimestamp,
  isValidTimezone,
  localizeError,
  localizeStatus,
  normalizeTimezone,
  parseAcceptLanguage,
  resolveSupportedLocale,
  t,
  toIntlLocale,
};

export type ResolvedLocalization = {
  locale: string;
  timezone: string;
};

/**
 * Resolves effective localization for an HTTP request:
 *   ?locale= query param -> Accept-Language header -> tenant.locale -> en_US
 *   ?timezone= query param (if valid) -> tenant.timezone -> UTC
 */
export function resolveRequestLocalization(
  request: Request,
  tenantDefaults?: { locale?: string | null; timezone?: string | null },
): ResolvedLocalization {
  const url = new URL(request.url);
  const queryLocale = url.searchParams.get('locale');
  const queryTz = url.searchParams.get('timezone');
  const acceptLang = parseAcceptLanguage(request.headers.get('accept-language'));

  const locale = queryLocale?.trim()
    ? resolveSupportedLocale(queryLocale)
    : acceptLang ?? (tenantDefaults?.locale ? resolveSupportedLocale(tenantDefaults.locale) : DEFAULT_LOCALE);

  const timezone =
    queryTz && isValidTimezone(queryTz)
      ? queryTz.trim()
      : normalizeTimezone(tenantDefaults?.timezone ?? DEFAULT_TIMEZONE);

  return { locale, timezone };
}
