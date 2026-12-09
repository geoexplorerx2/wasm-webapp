const DEFAULT_LOCALE = 'en-US';
const DEFAULT_TIMEZONE = 'UTC';

const ERROR_MESSAGES: Record<string, Record<string, string>> = {
  en: {
    NOT_FOUND: 'Resource not found',
    VALIDATION: 'Invalid input',
    UNAUTHORIZED: 'Unauthorized',
    FORBIDDEN: 'Forbidden',
    RATE_LIMITED: 'Rate limit exceeded',
    SIGNATURE_INVALID: 'Signature verification failed',
    CONFLICT: 'Conflict',
    INTERNAL: 'Internal server error',
  },
  fa: {
    NOT_FOUND: 'منبع مورد نظر یافت نشد',
    VALIDATION: 'ورودی نامعتبر است',
    UNAUTHORIZED: 'احراز هویت انجام نشده است',
    FORBIDDEN: 'دسترسی غیرمجاز است',
    RATE_LIMITED: 'سقف مجاز درخواست یا سهمیه پر شده است',
    SIGNATURE_INVALID: 'تأیید امضای دیجیتال ناموفق بود',
    CONFLICT: 'تداخل در وضعیت منبع وجود دارد',
    INTERNAL: 'خطای داخلی سرور',
  },
  de: {
    NOT_FOUND: 'Ressource nicht gefunden',
    VALIDATION: 'Ungültige Eingabe',
    UNAUTHORIZED: 'Nicht autorisiert',
    FORBIDDEN: 'Zugriff verweigert',
    RATE_LIMITED: 'Ratenlimit oder Kontingent überschritten',
    SIGNATURE_INVALID: 'Signaturprüfung fehlgeschlagen',
    CONFLICT: 'Konflikt',
    INTERNAL: 'Interner Serverfehler',
  },
  es: {
    NOT_FOUND: 'Recurso no encontrado',
    VALIDATION: 'Entrada no válida',
    UNAUTHORIZED: 'No autorizado',
    FORBIDDEN: 'Acceso denegado',
    RATE_LIMITED: 'Límite de tasa o cuota excedido',
    SIGNATURE_INVALID: 'Error de verificación de firma',
    CONFLICT: 'Conflicto',
    INTERNAL: 'Error interno del servidor',
  },
  fr: {
    NOT_FOUND: 'Ressource introuvable',
    VALIDATION: 'Entrée invalide',
    UNAUTHORIZED: 'Non autorisé',
    FORBIDDEN: 'Accès refusé',
    RATE_LIMITED: 'Limite de débit ou quota dépassé',
    SIGNATURE_INVALID: 'Échec de vérification de signature',
    CONFLICT: 'Conflit',
    INTERNAL: 'Erreur interne du serveur',
  },
  ar: {
    NOT_FOUND: 'المورد غير موجود',
    VALIDATION: 'إدخال غير صالح',
    UNAUTHORIZED: 'غير مصرح به',
    FORBIDDEN: 'ممنوع الوصول',
    RATE_LIMITED: 'تم تجاوز الحد المسموح',
    SIGNATURE_INVALID: 'فشل التحقق من التوقيع',
    CONFLICT: 'تعارض',
    INTERNAL: 'خطأ داخلي في الخادم',
  },
};

const STATUS_LABELS: Record<string, Record<string, string>> = {
  en: {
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
  },
  fa: {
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
  },
  de: {
    received: 'Empfangen',
    queued: 'In Warteschlange',
    delivering: 'Wird zugestellt',
    delivered: 'Zugestellt',
    partial: 'Teilweise zugestellt',
    failed: 'Fehlgeschlagen',
    dead_letter: 'Unzustellbar (DLQ)',
    replayed: 'Erneut gesendet',
    pending: 'Ausstehend',
    discarded: 'Verworfen',
    scheduled: 'Geplant',
    in_flight: 'In Bearbeitung',
    success: 'Erfolgreich',
    skipped: 'Übersprungen',
    active: 'Aktiv',
    paused: 'Pausiert',
    deleted: 'Gelöscht',
  },
};

export function normalizeLocale(locale?: string | null): string {
  if (!locale || !locale.trim()) return DEFAULT_LOCALE;
  const normalized = locale.trim().replace(/_/g, '-');
  try {
    return Intl.getCanonicalLocales(normalized)[0] ?? DEFAULT_LOCALE;
  } catch {
    return DEFAULT_LOCALE;
  }
}

export function normalizeTimezone(timezone?: string | null): string {
  if (!timezone || !timezone.trim()) return DEFAULT_TIMEZONE;
  try {
    new Intl.DateTimeFormat(DEFAULT_LOCALE, { timeZone: timezone.trim() });
    return timezone.trim();
  } catch {
    return DEFAULT_TIMEZONE;
  }
}

function languageCode(locale?: string | null): string {
  const canonical = normalizeLocale(locale);
  return canonical.split('-')[0].toLowerCase();
}

/** Parse MySQL UTC DATETIME(6) string (`YYYY-MM-DD HH:MM:SS(.ffffff)`) to Date. */
export function parseUtc6(utc6: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?$/.exec(utc6.trim());
  if (!m) {
    const d = new Date(utc6);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const ms = m[7] ? Number(m[7].slice(0, 3).padEnd(3, '0')) : 0;
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6]), ms));
}

export function formatTimestamp(utc6: string | null | undefined, locale?: string | null, timezone?: string | null): string | null {
  if (!utc6) return null;
  const date = parseUtc6(utc6);
  if (!date) return utc6;
  const loc = normalizeLocale(locale);
  const tz = normalizeTimezone(timezone);
  return new Intl.DateTimeFormat(loc, {
    timeZone: tz,
    dateStyle: 'medium',
    timeStyle: 'medium',
  }).format(date);
}

export function localizeError(code: string, fallbackMessage: string, locale?: string | null): string {
  const lang = languageCode(locale);
  if (lang === 'en') return fallbackMessage;
  return ERROR_MESSAGES[lang]?.[code] ?? fallbackMessage;
}

export function localizeStatus(status: string, locale?: string | null): string {
  const lang = languageCode(locale);
  return STATUS_LABELS[lang]?.[status] ?? STATUS_LABELS.en[status] ?? status;
}
