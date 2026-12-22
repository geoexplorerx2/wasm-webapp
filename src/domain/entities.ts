import type { Uuid } from '../lib/uuid';
import type { DbaasLimits, QuotaLimits, RetryPolicy, RateLimit, Price } from './value-objects';

export type { Uuid };

// --- enums (string unions mirror the MySQL ENUM columns) ---
export type TenantStatus = 'active' | 'suspended' | 'deleted';
export type UserRole = 'owner' | 'admin' | 'member';
export type UserStatus = 'active' | 'suspended' | 'deleted';
export type BillingStatus = 'active' | 'trialing' | 'past_due' | 'canceled' | 'pending_payment';
export type ApiKeyStatus = 'active' | 'revoked' | 'expired';
export type EndpointStatus = 'active' | 'paused' | 'deleted';
export type RuleKind = 'filter' | 'validation' | 'transform';
export type EventDirection = 'inbound' | 'outbound';
export type StorageDriver = 'inline' | 'minio';
export type SignatureStatus = 'not_required' | 'verified' | 'failed' | 'skipped';
export type EventStatus =
  | 'received'
  | 'queued'
  | 'delivering'
  | 'delivered'
  | 'partial'
  | 'failed'
  | 'dead_letter'
  | 'replayed';
export type AttemptStatus = 'scheduled' | 'in_flight' | 'success' | 'failed' | 'dead_letter' | 'skipped';
export type ErrorClass =
  | 'none'
  | 'network'
  | 'timeout'
  | 'tls'
  | 'dns'
  | 'http_4xx'
  | 'http_5xx'
  | 'rate_limited'
  | 'validation'
  | 'signature'
  | 'internal';
export type DeadLetterStatus = 'pending' | 'replayed' | 'discarded';

// --- Identity & Access ---
export interface Plan {
  id: number;
  code: string;
  name: string;
  description: string | null;
  quotaLimits: QuotaLimits;
  dbaasLimits: DbaasLimits;
  price: Price | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface User {
  id: number;
  tenantId: number;
  email: string;
  passwordHash: string;
  fullName: string;
  role: UserRole;
  status: UserStatus;
  createdAt: string;
  updatedAt: string;
}

export interface UserSession {
  id: number;
  userId: number;
  tokenHash: Buffer;
  expiresAt: string;
  createdAt: string;
}

export interface TenantSubscription {
  id: number;
  tenantId: number;
  planId: number;
  billingStatus: BillingStatus;
  billingProviderRef: string | null;
  currentPeriodStart: string;
  currentPeriodEnd: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Tenant {
  id: number;
  ulid: string;
  name: string;
  slug: string;
  planId: number | null;
  status: TenantStatus;
  locale: string;
  timezone: string;
  quotaLimits: QuotaLimits | null;
  metadata: unknown | null;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ApiKey {
  id: number;
  tenantId: number;
  name: string;
  keyPrefix: string;
  keyHash: Buffer;
  scopes: string[];
  status: ApiKeyStatus;
  expiresAt: string | null;
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

// --- Configuration & Rules ---
export interface Endpoint {
  id: number;
  tenantId: number;
  name: string;
  endpointKey: string;
  status: EndpointStatus;
  signingAlgorithm: string;
  signingSecretEnc: Buffer | null;
  signingSecretKid: string | null;
  signatureHeader: string | null;
  verificationConfig: unknown | null;
  idempotencyHeader: string | null;
  maxPayloadBytes: number;
  ingestTimeoutMs: number;
  metadata: unknown | null;
  createdAt: string;
  updatedAt: string;
}

export interface Destination {
  id: number;
  tenantId: number;
  name: string;
  url: string;
  method: string;
  customHeaders: unknown | null;
  signingAlgorithm: string;
  signingSecretEnc: Buffer | null;
  signingSecretKid: string | null;
  signatureHeader: string | null;
  filterRuleId: number | null;
  validationRuleId: number | null;
  transformRuleId: number | null;
  retryPolicy: RetryPolicy;
  timeoutMs: number;
  rateLimit: RateLimit | null;
  maxPayloadBytes: number;
  status: EndpointStatus;
  metadata: unknown | null;
  createdAt: string;
  updatedAt: string;
}

export interface Subscription {
  id: number;
  tenantId: number;
  endpointId: number;
  destinationId: number;
  enabled: boolean;
  filterRuleId: number | null;
  validationRuleId: number | null;
  transformRuleId: number | null;
  retryPolicy: RetryPolicy | null;
  rateLimit: RateLimit | null;
  createdAt: string;
  updatedAt: string;
}

export interface Rule {
  id: number;
  tenantId: number;
  name: string;
  kind: RuleKind;
  expression: unknown;
  schemaVersion: number;
  compiledArtifactKey: string | null;
  createdAt: string;
  updatedAt: string;
}

// --- Ingestion, Delivery & Audit (partitioned logs) ---
export interface WebhookEvent {
  id: Uuid;
  tenantId: number;
  endpointId: number;
  direction: EventDirection;
  type: string | null;
  idempotencyKey: string | null;
  headers: unknown | null;
  metadata: unknown | null;
  payload: Buffer | null;
  storageDriver: StorageDriver;
  objectKey: string | null;
  payloadSizeBytes: number;
  payloadHash: Buffer | null;
  payloadContentType: string | null;
  signatureStatus: SignatureStatus;
  verificationError: string | null;
  status: EventStatus;
  createdAt: string;
}

export interface DeliveryAttempt {
  id: Uuid;
  tenantId: number;
  eventId: Uuid;
  endpointId: number | null;
  destinationId: number;
  subscriptionId: number | null;
  attemptNumber: number;
  status: AttemptStatus;
  scheduledFor: string;
  requestUrl: string;
  requestHeaders: unknown | null;
  requestBody: Buffer | null;
  responseStatusCode: number | null;
  responseHeaders: unknown | null;
  responseBody: Buffer | null;
  latencyMs: number | null;
  errorClass: ErrorClass | null;
  errorMessage: string | null;
  retryable: boolean | null;
  nextRetryAt: string | null;
  isReplay: boolean;
  replayParentAttemptId: Uuid | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
}

export interface DeadLetterEvent {
  id: Uuid;
  tenantId: number;
  eventId: Uuid;
  endpointId: number | null;
  destinationId: number;
  subscriptionId: number | null;
  lastAttemptId: Uuid | null;
  attemptsCount: number;
  errorClass: ErrorClass;
  errorMessage: string | null;
  status: DeadLetterStatus;
  replayedAt: string | null;
  replayAttemptId: Uuid | null;
  createdAt: string;
}
