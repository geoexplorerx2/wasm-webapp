export const SUPPORTED_LOCALES = ['en_US', 'fa_IR', 'tr_TR'] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

export const DEFAULT_LOCALE: SupportedLocale = 'en_US';
export const DEFAULT_TIMEZONE = 'UTC';

export type LocaleDictionary = {
  labels: Record<string, string>;
  errors: Record<string, string>;
  statuses: Record<string, string>;
};

export const DICTIONARIES: Record<SupportedLocale, LocaleDictionary> = {
  en_US: {
    labels: {
      platformTitle: 'Webhook Management Platform',
      billingPeriodMonth: 'per month',
      billingPeriodYear: 'per year',
      region: 'Region',
      plan: 'Plan',
      quotaLimits: 'Quota Limits',
      usage: 'Usage',
    },
    errors: {
      NOT_FOUND: 'Resource not found',
      VALIDATION: 'Invalid input',
      UNAUTHORIZED: 'Unauthorized',
      FORBIDDEN: 'Forbidden',
      RATE_LIMITED: 'Rate limit exceeded',
      SIGNATURE_INVALID: 'Signature verification failed',
      CONFLICT: 'Conflict',
      INTERNAL: 'Internal server error',
    },
    statuses: {
      received: 'Received',
      queued: 'Queued',
      delivering: 'Delivering',
      delivered: 'Delivered',
      partial: 'Partially Delivered',
      failed: 'Failed',
      dead_letter: 'Dead Lettered',
      replayed: 'Replayed',
      pending: 'Pending',
      discarded: 'Discarded',
      scheduled: 'Scheduled',
      in_flight: 'In Flight',
      success: 'Succeeded',
      skipped: 'Skipped',
      active: 'Active',
      paused: 'Paused',
      deleted: 'Deleted',
      suspended: 'Suspended',
    },
  },
  fa_IR: {
    labels: {
      platformTitle: 'پلتفرم مدیریت وب‌هوک',
      billingPeriodMonth: 'ماهانه',
      billingPeriodYear: 'سالانه',
      region: 'منطقه',
      plan: 'طرح',
      quotaLimits: 'محدودیت‌های سهمیه',
      usage: 'مصرف',
    },
    errors: {
      NOT_FOUND: 'منبع مورد نظر یافت نشد',
      VALIDATION: 'ورودی نامعتبر است',
      UNAUTHORIZED: 'احراز هویت انجام نشده است',
      FORBIDDEN: 'دسترسی غیرمجاز است',
      RATE_LIMITED: 'سقف مجاز درخواست یا سهمیه پر شده است',
      SIGNATURE_INVALID: 'تأیید امضای دیجیتال ناموفق بود',
      CONFLICT: 'تداخل در وضعیت منبع وجود دارد',
      INTERNAL: 'خطای داخلی سرور',
    },
    statuses: {
      received: 'دریافت شده',
      queued: 'در صف ارسال',
      delivering: 'در حال ارسال',
      delivered: 'تحویل داده شده',
      partial: 'تحویل جزئی',
      failed: 'ناموفق',
      dead_letter: 'منتقل به صف خطا',
      replayed: 'بازپخش شده',
      pending: 'در انتظار',
      discarded: 'نادیده گرفته شده',
      scheduled: 'زمان‌بندی شده',
      in_flight: 'در حال اجرا',
      success: 'موفق',
      skipped: 'رد شده',
      active: 'فعال',
      paused: 'متوقف',
      deleted: 'حذف شده',
      suspended: 'معلق',
    },
  },
  tr_TR: {
    labels: {
      platformTitle: 'Webhook Yönetim Platformu',
      billingPeriodMonth: 'aylık',
      billingPeriodYear: 'yıllık',
      region: 'Bölge',
      plan: 'Plan',
      quotaLimits: 'Kota Limitleri',
      usage: 'Kullanım',
    },
    errors: {
      NOT_FOUND: 'Kaynak bulunamadı',
      VALIDATION: 'Geçersiz girdi',
      UNAUTHORIZED: 'Yetkisiz erişim',
      FORBIDDEN: 'Erişim reddedildi',
      RATE_LIMITED: 'İstek veya kota sınırı aşıldı',
      SIGNATURE_INVALID: 'İmza doğrulaması başarısız oldu',
      CONFLICT: 'Kaynak durumu çakışması',
      INTERNAL: 'Dahili sunucu hatası',
    },
    statuses: {
      received: 'Alındı',
      queued: 'Kuyruğa Alındı',
      delivering: 'İletiliyor',
      delivered: 'Teslim Edildi',
      partial: 'Kısmen Teslim Edildi',
      failed: 'Başarısız',
      dead_letter: 'Ölü Mektup Kuyruğunda',
      replayed: 'Yeniden Gönderildi',
      pending: 'Beklemede',
      discarded: 'Yoksayıldı',
      scheduled: 'Planlandı',
      in_flight: 'İşleniyor',
      success: 'Başarılı',
      skipped: 'Atlandı',
      active: 'Etkin',
      paused: 'Duraklatıldı',
      deleted: 'Silindi',
      suspended: 'Askıya Alındı',
    },
  },
};

export function resolveSupportedLocale(input?: string | null): SupportedLocale {
  if (!input || !input.trim()) return DEFAULT_LOCALE;
  const norm = input.trim().replace(/-/g, '_').toLowerCase();
  if (norm === 'fa' || norm.startsWith('fa_')) return 'fa_IR';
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
