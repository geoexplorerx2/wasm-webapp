export const SUPPORTED_LOCALES = ['en_US', 'fa_IR', 'tr_TR'] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

export const DEFAULT_LOCALE: SupportedLocale = 'en_US';
export const DEFAULT_TIMEZONE = 'UTC';

export function getLocaleDir(locale?: string | null): 'rtl' | 'ltr' {
  return resolveSupportedLocale(locale) === 'fa_IR' ? 'rtl' : 'ltr';
}

export type LocaleDictionary = {
  labels: Record<string, string>;
  errors: Record<string, string>;
  statuses: Record<string, string>;
};

export const DICTIONARIES: Record<SupportedLocale, LocaleDictionary> = {
  en_US: {
    labels: {
      platformTitle: 'Webhook Management Platform',
      platformSubtitle: 'Multi-tenant ingestion, routing, WASM rule evaluation & dead-letter replay',
      billingPeriodMonth: 'per month',
      billingPeriodYear: 'per year',
      region: 'Region',
      plan: 'Plan',
      quotaLimits: 'Quota Limits',
      usage: 'Usage',
      localeEn: 'English (en_US)',
      localeFa: 'فارسی (fa_IR)',
      localeTr: 'Türkçe (tr_TR)',
      apiKeyLabel: 'API Key',
      apiKeyPlaceholder: 'Paste Bearer API key...',
      connectBtn: 'Connect',
      disconnectBtn: 'Clear',
      refreshBtn: 'Refresh',
      localeLabel: 'Locale',
      timezoneLabel: 'Timezone',
      regionLabel: 'Region',
      saveSettingsBtn: 'Save Locale & TZ',
      tabOverview: 'Overview & Plans',
      tabEndpoints: 'Endpoints',
      tabDestinations: 'Destinations',
      tabRules: 'Rules',
      tabSubscriptions: 'Subscriptions',
      tabLogs: 'Events & Attempts',
      tabDlq: 'Dead Letters',
      authRequiredHint: 'Enter a valid tenant API key above to load plans, resources, and logs.',
      currentPlanTitle: 'Current Tenant Plan & Usage',
      availablePlansTitle: 'Available Regional Plans',
      switchPlanBtn: 'Switch Plan',
      activePlanBadge: 'Current',
      endpointsUsage: 'Endpoints',
      destinationsUsage: 'Destinations',
      monthlyEventsUsage: 'Monthly Events',
      maxPayloadLabel: 'Max Payload (bytes)',
      rpsLimitLabel: 'Rate Limit (RPS)',
      retentionLabel: 'Retention (days)',
      createEndpointTitle: 'Create Endpoint',
      createDestinationTitle: 'Create Destination',
      createRuleTitle: 'Create Rule',
      createSubscriptionTitle: 'Create Subscription',
      nameLabel: 'Name',
      urlLabel: 'URL',
      methodLabel: 'Method',
      signingAlgoLabel: 'Signing Algorithm',
      signingSecretLabel: 'Signing Secret',
      signatureHeaderLabel: 'Signature Header',
      idempotencyHeaderLabel: 'Idempotency Header',
      ruleKindLabel: 'Rule Kind',
      ruleExpressionLabel: 'Expression (JSON)',
      endpointLabel: 'Endpoint',
      destinationLabel: 'Destination',
      filterRuleLabel: 'Filter Rule',
      validationRuleLabel: 'Validation Rule',
      noneOption: 'None',
      createBtn: 'Create',
      pauseBtn: 'Pause',
      activateBtn: 'Activate',
      enableBtn: 'Enable',
      disableBtn: 'Disable',
      deleteBtn: 'Delete',
      replayBtn: 'Replay',
      discardBtn: 'Discard',
      colId: 'ID',
      colName: 'Name',
      colKey: 'Key / Target',
      colStatus: 'Status',
      colCreated: 'Created',
      colActions: 'Actions',
      colType: 'Type',
      colSignature: 'Signature',
      colAttempt: 'Attempt',
      colLatency: 'Latency (ms)',
      colError: 'Error',
      emptyList: 'No records found.',
      loadingText: 'Loading...',
      savedNotice: 'Saved successfully.',
      replayedNotice: 'Dead-letter replay queued.',
      discardedNotice: 'Dead-letter discarded.',
      swaggerLink: 'OpenAPI Docs',
      seedDemoBtn: 'Seed Demo Tenant',
      signInTitle: 'Sign In',
      registerTitle: 'Create Account',
      logoutBtn: 'Logout',
      emailLabel: 'Email',
      passwordLabel: 'Password (min 8 chars)',
      fullNameLabel: 'Full Name',
      workspaceNameLabel: 'Workspace / Tenant Name',
      signInBtn: 'Sign In',
      registerBtn: 'Register & Start',
      signedInAs: 'Signed in as',
      apiKeyModeBtn: 'API Key Mode',
      sessionModeBtn: 'Session Auth',
      paidPlansTitle: 'Paid Multi-Service Plans',
      webhookQuotasTitle: 'Webhook Quotas',
      dbaasQuotasTitle: 'DBaaS Quotas',
      dbInstancesLabel: 'DB Instances',
      dbStorageLabel: 'DB Storage (GB)',
      dbMemoryLabel: 'DB Memory (MB)',
      dbEnginesLabel: 'Allowed Engines',
      backupRetentionLabel: 'Backup Retention (days)',
      upgradePlanBtn: 'Upgrade / Switch Plan',
      billingStatusLabel: 'Billing Status',
      initialApiKeyNotice: 'Account created. Save your initial API key:',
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
      trialing: 'Trialing',
      past_due: 'Past Due',
      canceled: 'Canceled',
      pending_payment: 'Pending Payment',
    },
  },
  fa_IR: {
    labels: {
      platformTitle: 'پلتفرم مدیریت وب‌هوک',
      platformSubtitle: 'دریافت چندمستأجری، مسیریابی، ارزیابی قوانین WASM و بازپخش صف خطا',
      billingPeriodMonth: 'ماهانه',
      billingPeriodYear: 'سالانه',
      region: 'منطقه',
      plan: 'طرح',
      quotaLimits: 'محدودیت‌های سهمیه',
      usage: 'مصرف',
      localeEn: 'English (en_US)',
      localeFa: 'فارسی (fa_IR)',
      localeTr: 'Türkçe (tr_TR)',
      apiKeyLabel: 'کلید API',
      apiKeyPlaceholder: 'کلید API را وارد کنید...',
      connectBtn: 'اتصال',
      disconnectBtn: 'پاک کردن',
      refreshBtn: 'بروزرسانی',
      localeLabel: 'زبان',
      timezoneLabel: 'منطقه زمانی',
      regionLabel: 'منطقه قیمت‌گذاری',
      saveSettingsBtn: 'ذخیره زبان و زمان',
      tabOverview: 'نمای کلی و طرح‌ها',
      tabEndpoints: 'نقاط ورودی',
      tabDestinations: 'مقصدها',
      tabRules: 'قوانین',
      tabSubscriptions: 'اشتراک‌ها',
      tabLogs: 'رویدادها و تلاش‌ها',
      tabDlq: 'صف خطا (DLQ)',
      authRequiredHint: 'برای مشاهده طرح‌ها، منابع و گزارش‌ها، کلید API مستأجر را وارد کنید.',
      currentPlanTitle: 'طرح فعلی و مصرف مستأجر',
      availablePlansTitle: 'طرح‌های منطقه‌ای موجود',
      switchPlanBtn: 'تغییر طرح',
      activePlanBadge: 'فعلی',
      endpointsUsage: 'نقاط ورودی',
      destinationsUsage: 'مقصدها',
      monthlyEventsUsage: 'رویدادهای ماهانه',
      maxPayloadLabel: 'حداکثر حجم (بایت)',
      rpsLimitLabel: 'محدودیت نرخ (RPS)',
      retentionLabel: 'نگهداری (روز)',
      createEndpointTitle: 'ایجاد نقطه ورودی',
      createDestinationTitle: 'ایجاد مقصد',
      createRuleTitle: 'ایجاد قانون',
      createSubscriptionTitle: 'ایجاد اشتراک',
      nameLabel: 'نام',
      urlLabel: 'نشانی URL',
      methodLabel: 'متد',
      signingAlgoLabel: 'الگوریتم امضا',
      signingSecretLabel: 'کلید مخفی امضا',
      signatureHeaderLabel: 'هدر امضا',
      idempotencyHeaderLabel: 'هدر یکتایی',
      ruleKindLabel: 'نوع قانون',
      ruleExpressionLabel: 'عبارت (JSON)',
      endpointLabel: 'نقطه ورودی',
      destinationLabel: 'مقصد',
      filterRuleLabel: 'قانون فیلتر',
      validationRuleLabel: 'قانون اعتبارسنجی',
      noneOption: 'هیچ‌کدام',
      createBtn: 'ایجاد',
      pauseBtn: 'توقف',
      activateBtn: 'فعال‌سازی',
      enableBtn: 'فعال',
      disableBtn: 'غیرفعال',
      deleteBtn: 'حذف',
      replayBtn: 'بازپخش',
      discardBtn: 'نادیده گرفتن',
      colId: 'شناسه',
      colName: 'نام',
      colKey: 'کلید / مقصد',
      colStatus: 'وضعیت',
      colCreated: 'زمان ایجاد',
      colActions: 'عملیات',
      colType: 'نوع',
      colSignature: 'امضا',
      colAttempt: 'تلاش',
      colLatency: 'تاخیر (ms)',
      colError: 'خطا',
      emptyList: 'موردی یافت نشد.',
      loadingText: 'در حال بارگذاری...',
      savedNotice: 'با موفقیت ذخیره شد.',
      replayedNotice: 'بازپخش در صف قرار گرفت.',
      discardedNotice: 'مورد خطا نادیده گرفته شد.',
      swaggerLink: 'مستندات OpenAPI',
      seedDemoBtn: 'ایجاد مستأجر آزمایشی',
      signInTitle: 'ورود به حساب',
      registerTitle: 'ثبت‌نام',
      logoutBtn: 'خروج',
      emailLabel: 'ایمیل',
      passwordLabel: 'رمز عبور (حداقل ۸ کاراکتر)',
      fullNameLabel: 'نام و نام خانوادگی',
      workspaceNameLabel: 'نام فضای کاری / مستأجر',
      signInBtn: 'ورود',
      registerBtn: 'ثبت‌نام و شروع',
      signedInAs: 'وارد شده با حساب',
      apiKeyModeBtn: 'حالت کلید API',
      sessionModeBtn: 'احراز هویت نشست',
      paidPlansTitle: 'طرح‌های چندسرویسه پولی',
      webhookQuotasTitle: 'سهمیه وب‌هوک',
      dbaasQuotasTitle: 'سهمیه دیتابیس (DBaaS)',
      dbInstancesLabel: 'تعداد دیتابیس',
      dbStorageLabel: 'فضای ذخیره (GB)',
      dbMemoryLabel: 'حافظه (MB)',
      dbEnginesLabel: 'موتورهای مجاز',
      backupRetentionLabel: 'نگهداری بکاپ (روز)',
      upgradePlanBtn: 'ارتقا / تغییر طرح',
      billingStatusLabel: 'وضعیت صورتحساب',
      initialApiKeyNotice: 'حساب ایجاد شد. کلید API اولیه خود را ذخیره کنید:',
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
      trialing: 'دوره آزمایشی',
      past_due: 'سررسید گذشته',
      canceled: 'لغو شده',
      pending_payment: 'در انتظار پرداخت',
    },
  },
  tr_TR: {
    labels: {
      platformTitle: 'Webhook Yönetim Platformu',
      platformSubtitle: 'Çok kiracılı alım, yönlendirme, WASM kural motoru ve ölü mektup tekrarı',
      billingPeriodMonth: 'aylık',
      billingPeriodYear: 'yıllık',
      region: 'Bölge',
      plan: 'Plan',
      quotaLimits: 'Kota Limitleri',
      usage: 'Kullanım',
      localeEn: 'English (en_US)',
      localeFa: 'فارسی (fa_IR)',
      localeTr: 'Türkçe (tr_TR)',
      apiKeyLabel: 'API Anahtarı',
      apiKeyPlaceholder: 'Bearer API anahtarını girin...',
      connectBtn: 'Bağlan',
      disconnectBtn: 'Temizle',
      refreshBtn: 'Yenile',
      localeLabel: 'Dil',
      timezoneLabel: 'Saat Dilimi',
      regionLabel: 'Fiyat Bölgesi',
      saveSettingsBtn: 'Dil ve Saati Kaydet',
      tabOverview: 'Genel Bakış ve Planlar',
      tabEndpoints: 'Uç Noktalar',
      tabDestinations: 'Hedefler',
      tabRules: 'Kurallar',
      tabSubscriptions: 'Abonelikler',
      tabLogs: 'Olaylar ve Denemeler',
      tabDlq: 'Ölü Mektuplar',
      authRequiredHint: 'Planları, kaynakları ve günlükleri yüklemek için geçerli bir API anahtarı girin.',
      currentPlanTitle: 'Mevcut Kiracı Planı ve Kullanımı',
      availablePlansTitle: 'Mevcut Bölgesel Planlar',
      switchPlanBtn: 'Planı Değiştir',
      activePlanBadge: 'Mevcut',
      endpointsUsage: 'Uç Noktalar',
      destinationsUsage: 'Hedefler',
      monthlyEventsUsage: 'Aylık Olaylar',
      maxPayloadLabel: 'Maks. Yük (bayt)',
      rpsLimitLabel: 'Hız Sınırı (RPS)',
      retentionLabel: 'Saklama (gün)',
      createEndpointTitle: 'Uç Nokta Oluştur',
      createDestinationTitle: 'Hedef Oluştur',
      createRuleTitle: 'Kural Oluştur',
      createSubscriptionTitle: 'Abonelik Oluştur',
      nameLabel: 'Ad',
      urlLabel: 'URL',
      methodLabel: 'Metot',
      signingAlgoLabel: 'İmzalama Algoritması',
      signingSecretLabel: 'İmzalama Gizli Anahtarı',
      signatureHeaderLabel: 'İmza Başlığı',
      idempotencyHeaderLabel: 'Tekillik Başlığı',
      ruleKindLabel: 'Kural Türü',
      ruleExpressionLabel: 'İfade (JSON)',
      endpointLabel: 'Uç Nokta',
      destinationLabel: 'Hedef',
      filterRuleLabel: 'Filtre Kuralı',
      validationRuleLabel: 'Doğrulama Kuralı',
      noneOption: 'Yok',
      createBtn: 'Oluştur',
      pauseBtn: 'Duraklat',
      activateBtn: 'Etkinleştir',
      enableBtn: 'Aç',
      disableBtn: 'Kapat',
      deleteBtn: 'Sil',
      replayBtn: 'Yeniden Gönder',
      discardBtn: 'Yoksay',
      colId: 'ID',
      colName: 'Ad',
      colKey: 'Anahtar / Hedef',
      colStatus: 'Durum',
      colCreated: 'Oluşturulma',
      colActions: 'İşlemler',
      colType: 'Tür',
      colSignature: 'İmza',
      colAttempt: 'Deneme',
      colLatency: 'Gecikme (ms)',
      colError: 'Hata',
      emptyList: 'Kayıt bulunamadı.',
      loadingText: 'Yükleniyor...',
      savedNotice: 'Başarıyla kaydedildi.',
      replayedNotice: 'Yeniden gönderim kuyruğa eklendi.',
      discardedNotice: 'Ölü mektup yoksayıldı.',
      swaggerLink: 'OpenAPI Belgeleri',
      seedDemoBtn: 'Demo Kiracı Oluştur',
      signInTitle: 'Giriş Yap',
      registerTitle: 'Hesap Oluştur',
      logoutBtn: 'Çıkış Yap',
      emailLabel: 'E-posta',
      passwordLabel: 'Şifre (en az 8 karakter)',
      fullNameLabel: 'Ad Soyad',
      workspaceNameLabel: 'Çalışma Alanı / Kiracı Adı',
      signInBtn: 'Giriş Yap',
      registerBtn: 'Kayıt Ol ve Başla',
      signedInAs: 'Oturum açıldı:',
      apiKeyModeBtn: 'API Anahtarı Modu',
      sessionModeBtn: 'Oturum Kimlik Doğrulama',
      paidPlansTitle: 'Ücretli Çoklu Hizmet Planları',
      webhookQuotasTitle: 'Webhook Kotaları',
      dbaasQuotasTitle: 'DBaaS Kotaları',
      dbInstancesLabel: 'DB Örnekleri',
      dbStorageLabel: 'DB Depolama (GB)',
      dbMemoryLabel: 'DB Bellek (MB)',
      dbEnginesLabel: 'İzin Verilen Motorlar',
      backupRetentionLabel: 'Yedek Saklama (gün)',
      upgradePlanBtn: 'Planı Yükselt / Değiştir',
      billingStatusLabel: 'Fatura Durumu',
      initialApiKeyNotice: 'Hesap oluşturuldu. İlk API anahtarınızı kaydedin:',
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
      trialing: 'Deneme',
      past_due: 'Gecikmiş',
      canceled: 'İptal Edildi',
      pending_payment: 'Ödeme Bekleniyor',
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
