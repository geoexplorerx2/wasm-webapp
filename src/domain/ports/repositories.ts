import type {
  ApiKey,
  AttemptStatus,
  DeadLetterEvent,
  DeadLetterStatus,
  DeliveryAttempt,
  Destination,
  Endpoint,
  EventStatus,
  Plan,
  Rule,
  RuleKind,
  Subscription,
  Tenant,
  TenantSubscription,
  User,
  UserSession,
  Uuid,
  WebhookEvent,
} from '../entities';

/**
 * Repository ports (interfaces) for the persistence boundary.
 * Implementations live in src/infrastructure/db/repositories (MySQL).
 * This is the Dependency Inversion seam: use cases depend on these
 * abstractions, never on mysql2 directly.
 */

export interface PlanRepository {
  findById(id: number): Promise<Plan | null>;
  findByCode(code: string): Promise<Plan | null>;
  listActive(): Promise<Plan[]>;
}

export interface TenantRepository {
  findById(id: number): Promise<Tenant | null>;
  findByUlid(ulid: string): Promise<Tenant | null>;
  create(data: Omit<Tenant, 'id' | 'deletedAt' | 'createdAt' | 'updatedAt'>): Promise<Tenant>;
  updatePlan(tenantId: number, planId: number): Promise<Tenant | null>;
  updateLocalization(tenantId: number, patch: { locale?: string; timezone?: string }): Promise<Tenant | null>;
}

export interface ApiKeyRepository {
  findByPrefix(prefix: string): Promise<ApiKey | null>;
  findAllByPrefix(prefix: string): Promise<ApiKey[]>;
  create(data: Omit<ApiKey, 'id' | 'lastUsedAt' | 'revokedAt' | 'createdAt' | 'updatedAt'>): Promise<ApiKey>;
  touchLastUsed(id: number): Promise<void>;
}

export interface UserRepository {
  findById(id: number): Promise<User | null>;
  findByEmail(email: string): Promise<User | null>;
  create(data: Omit<User, 'id' | 'createdAt' | 'updatedAt'>): Promise<User>;
}

export interface UserSessionRepository {
  create(data: Omit<UserSession, 'id' | 'createdAt'>): Promise<UserSession>;
  findByTokenHash(tokenHash: Buffer): Promise<UserSession | null>;
  deleteByTokenHash(tokenHash: Buffer): Promise<void>;
}

export interface TenantSubscriptionRepository {
  findByTenantId(tenantId: number): Promise<TenantSubscription | null>;
  upsert(data: Omit<TenantSubscription, 'id' | 'createdAt' | 'updatedAt'>): Promise<TenantSubscription>;
}

export interface EndpointRepository {
  findById(id: number): Promise<Endpoint | null>;
  findByKey(endpointKey: string): Promise<Endpoint | null>;
  listByTenant(tenantId: number): Promise<Endpoint[]>;
  create(data: Omit<Endpoint, 'id' | 'createdAt' | 'updatedAt'>): Promise<Endpoint>;
  update(
    id: number,
    tenantId: number,
    patch: Partial<Omit<Endpoint, 'id' | 'tenantId' | 'endpointKey' | 'createdAt' | 'updatedAt'>>,
  ): Promise<Endpoint | null>;
  softDelete(id: number, tenantId: number): Promise<boolean>;
  countActiveByTenant(tenantId: number): Promise<number>;
}

export interface DestinationRepository {
  findById(id: number): Promise<Destination | null>;
  listByTenant(tenantId: number): Promise<Destination[]>;
  create(data: Omit<Destination, 'id' | 'createdAt' | 'updatedAt'>): Promise<Destination>;
  update(
    id: number,
    tenantId: number,
    patch: Partial<Omit<Destination, 'id' | 'tenantId' | 'createdAt' | 'updatedAt'>>,
  ): Promise<Destination | null>;
  softDelete(id: number, tenantId: number): Promise<boolean>;
  countActiveByTenant(tenantId: number): Promise<number>;
}

export interface SubscriptionRepository {
  findById(id: number): Promise<Subscription | null>;
  findByEndpointAndDestination(endpointId: number, destinationId: number): Promise<Subscription | null>;
  listActiveByEndpoint(endpointId: number): Promise<Subscription[]>;
  listByTenant(tenantId: number, filter?: { endpointId?: number; destinationId?: number }): Promise<Subscription[]>;
  create(data: Omit<Subscription, 'id' | 'createdAt' | 'updatedAt'>): Promise<Subscription>;
  update(
    id: number,
    tenantId: number,
    patch: Partial<Omit<Subscription, 'id' | 'tenantId' | 'endpointId' | 'destinationId' | 'createdAt' | 'updatedAt'>>,
  ): Promise<Subscription | null>;
  delete(id: number, tenantId: number): Promise<boolean>;
}

export interface RuleRepository {
  findById(id: number): Promise<Rule | null>;
  listByTenant(tenantId: number, kind?: RuleKind): Promise<Rule[]>;
  create(data: Omit<Rule, 'id' | 'createdAt' | 'updatedAt'>): Promise<Rule>;
  update(
    id: number,
    tenantId: number,
    patch: Partial<Omit<Rule, 'id' | 'tenantId' | 'createdAt' | 'updatedAt'>>,
  ): Promise<Rule | null>;
  delete(id: number, tenantId: number): Promise<boolean>;
}

/**
 * Partitioned (append-only) repositories. The `(id, created_at)` composite
 * primary key means writes always carry both; reads that target a single row
 * should pass `createdAt` so MySQL can prune partitions.
 */
export interface WebhookEventRepository {
  create(event: WebhookEvent): Promise<void>;
  /** When `createdAt` is omitted, the lookup falls back to `WHERE id = ?` (scans partitions). */
  findById(id: Uuid, createdAt?: string): Promise<WebhookEvent | null>;
  /** Durable idempotency fallback using `idx_ev_endpoint_idem_time` with partition pruning. */
  findByEndpointIdempotencyKey(
    endpointId: number,
    idempotencyKey: string,
    sinceUtc6: string,
  ): Promise<WebhookEvent | null>;
  listByTenant(
    tenantId: number,
    opts?: { endpointId?: number; status?: EventStatus; limit?: number; offset?: number },
  ): Promise<WebhookEvent[]>;
  updateStatus(id: Uuid, createdAt: string, status: EventStatus): Promise<void>;
  countByTenantInRange(tenantId: number, startUtc6: string, endUtc6: string): Promise<number>;
}

export interface DeliveryAttemptRepository {
  create(attempt: DeliveryAttempt): Promise<void>;
  updateOutcome(id: Uuid, createdAt: string, patch: Partial<DeliveryAttempt>): Promise<void>;
  /** When `createdAt` is omitted, the lookup falls back to `WHERE id = ?` (scans partitions). */
  findById(id: Uuid, createdAt?: string): Promise<DeliveryAttempt | null>;
  listByEvent(eventId: Uuid, createdAt: string): Promise<DeliveryAttempt[]>;
  listByTenant(
    tenantId: number,
    opts?: { eventId?: Uuid; destinationId?: number; status?: AttemptStatus; limit?: number; offset?: number },
  ): Promise<DeliveryAttempt[]>;
}

export interface DeadLetterRepository {
  create(entry: DeadLetterEvent): Promise<void>;
  /** When `createdAt` is omitted, the lookup falls back to `WHERE id = ?` (scans partitions). */
  findById(id: Uuid, createdAt?: string): Promise<DeadLetterEvent | null>;
  listByTenant(
    tenantId: number,
    opts?: { status?: DeadLetterStatus; destinationId?: number; limit?: number; offset?: number },
  ): Promise<DeadLetterEvent[]>;
  findPendingByEventAndDestination(eventId: Uuid, destinationId: number): Promise<DeadLetterEvent | null>;
  markReplayed(id: Uuid, createdAt: string, replayedAt: string, replayAttemptId: Uuid): Promise<boolean>;
  revertReplay(id: Uuid, createdAt: string, replayAttemptId: Uuid): Promise<boolean>;
  markDiscarded(id: Uuid, createdAt: string): Promise<boolean>;
}
