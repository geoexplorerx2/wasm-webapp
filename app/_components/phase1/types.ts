export type TenantSummary = {
  id: number;
  name: string;
  locale: string;
  timezone: string;
  planId: number | null;
};

export type SessionUserSummary = {
  id: number;
  email: string;
  fullName: string;
  role: string;
  tenantId: number;
};

export type ResolvedPriceView = {
  currency: string;
  amountCents: number;
  billingPeriod: string;
  region: string;
  formatted: string;
  billingPeriodLabel: string;
};

export type QuotaLimitsView = {
  maxEndpoints: number;
  maxDestinations: number;
  maxEventsPerMonth: number;
  maxPayloadBytes: number;
  retentionDays: number;
  rateLimitRps: number;
};

export type DbaasLimitsView = {
  maxDbInstances: number;
  maxDbStorageGb: number;
  maxDbMemoryMb: number;
  allowedDbEngines: string[];
  backupRetentionDays: number;
};

export type PlanItemView = {
  id: number;
  code: string;
  name: string;
  description: string | null;
  quotaLimits: QuotaLimitsView;
  dbaasLimits?: DbaasLimitsView;
  price: ResolvedPriceView | null;
};

export type TenantPlanSummary = {
  tenantId: number;
  locale: string;
  timezone: string;
  status: string;
  statusLabel: string;
  createdAtLocal: string | null;
  plan: PlanItemView | null;
  subscription?: {
    billingStatus: string;
    billingStatusLabel: string;
    billingProviderRef: string | null;
  } | null;
  effectiveQuotaLimits: QuotaLimitsView;
  effectiveDbaasLimits?: DbaasLimitsView;
  usage: {
    endpoints: number;
    destinations: number;
    monthlyEvents: number;
  };
};

export type EndpointView = {
  id: number;
  name: string;
  endpointKey: string;
  status: string;
  statusLabel?: string;
  signingAlgorithm: string;
  signatureHeader?: string | null;
  idempotencyHeader?: string | null;
  maxPayloadBytes: number;
  createdAt: string;
  createdAtLocal?: string | null;
};

export type DestinationView = {
  id: number;
  name: string;
  url: string;
  method: string;
  status: string;
  statusLabel?: string;
  signingAlgorithm: string;
  signatureHeader?: string | null;
  transformRuleId?: number | null;
  maxPayloadBytes: number;
  createdAt: string;
  createdAtLocal?: string | null;
};

export type RuleView = {
  id: number;
  name: string;
  kind: 'filter' | 'validation' | 'transform';
  expression: unknown;
  createdAt: string;
};

export type SubscriptionView = {
  id: number;
  endpointId: number;
  destinationId: number;
  enabled: boolean;
  filterRuleId: number | null;
  validationRuleId: number | null;
  transformRuleId?: number | null;
  createdAt: string;
};

export type EventView = {
  id: string;
  endpointId: number;
  type: string | null;
  signatureStatus: string;
  status: string;
  statusLabel?: string;
  headers?: unknown;
  payload?: string | null;
  payloadSizeBytes?: number;
  payloadContentType?: string | null;
  storageDriver?: string;
  createdAt: string;
  createdAtLocal?: string | null;
};

export type AttemptView = {
  id: string;
  eventId: string;
  destinationId: number;
  attemptNumber: number;
  status: string;
  statusLabel?: string;
  responseStatusCode: number | null;
  latencyMs: number | null;
  errorClass?: string | null;
  errorMessage: string | null;
  requestUrl?: string;
  responseBody?: string | null;
  createdAt: string;
  createdAtLocal?: string | null;
};

export type DeadLetterView = {
  id: string;
  eventId: string;
  destinationId: number;
  attemptsCount: number;
  errorClass: string;
  errorMessage: string | null;
  status: string;
  statusLabel?: string;
  createdAt: string;
  createdAtLocal?: string | null;
  replayedAtLocal?: string | null;
};

export type NavItemView = {
  id: string;
  href: string;
  label: string;
  active: boolean;
};

export type LocaleOptionView = {
  code: string;
  label: string;
};
