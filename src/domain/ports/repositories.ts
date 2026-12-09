import type {
  ApiKey,
  DeadLetterEvent,
  DeliveryAttempt,
  Destination,
  Endpoint,
  EventStatus,
  Plan,
  Rule,
  Subscription,
  Tenant,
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
}

export interface TenantRepository {
  findById(id: number): Promise<Tenant | null>;
  findByUlid(ulid: string): Promise<Tenant | null>;
}

export interface ApiKeyRepository {
  findByPrefix(prefix: string): Promise<ApiKey | null>;
  touchLastUsed(id: number): Promise<void>;
}

export interface EndpointRepository {
  findById(id: number): Promise<Endpoint | null>;
  findByKey(endpointKey: string): Promise<Endpoint | null>;
  countActiveByTenant(tenantId: number): Promise<number>;
}

export interface DestinationRepository {
  findById(id: number): Promise<Destination | null>;
  countActiveByTenant(tenantId: number): Promise<number>;
}

export interface SubscriptionRepository {
  findById(id: number): Promise<Subscription | null>;
  findByEndpointAndDestination(endpointId: number, destinationId: number): Promise<Subscription | null>;
  listActiveByEndpoint(endpointId: number): Promise<Subscription[]>;
}

export interface RuleRepository {
  findById(id: number): Promise<Rule | null>;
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
  updateStatus(id: Uuid, createdAt: string, status: EventStatus): Promise<void>;
  countByTenantInRange(tenantId: number, startUtc6: string, endUtc6: string): Promise<number>;
}

export interface DeliveryAttemptRepository {
  create(attempt: DeliveryAttempt): Promise<void>;
  updateOutcome(id: Uuid, createdAt: string, patch: Partial<DeliveryAttempt>): Promise<void>;
  /** When `createdAt` is omitted, the lookup falls back to `WHERE id = ?` (scans partitions). */
  findById(id: Uuid, createdAt?: string): Promise<DeliveryAttempt | null>;
  listByEvent(eventId: Uuid, createdAt: string): Promise<DeliveryAttempt[]>;
}

export interface DeadLetterRepository {
  create(entry: DeadLetterEvent): Promise<void>;
  /** When `createdAt` is omitted, the lookup falls back to `WHERE id = ?` (scans partitions). */
  findById(id: Uuid, createdAt?: string): Promise<DeadLetterEvent | null>;
  findPendingByEventAndDestination(eventId: Uuid, destinationId: number): Promise<DeadLetterEvent | null>;
  markReplayed(id: Uuid, createdAt: string, replayedAt: string, replayAttemptId: Uuid): Promise<void>;
  markDiscarded(id: Uuid, createdAt: string): Promise<void>;
}
