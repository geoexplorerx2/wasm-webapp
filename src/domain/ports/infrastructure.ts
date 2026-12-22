import type { StorageDriver, Uuid } from '../entities';

/** Where a payload lives (inline in MySQL, or offloaded to MinIO). */
export type PayloadDescriptor = {
  driver: StorageDriver;
  inline: Buffer | null;
  objectKey: string | null;
};

/** Payload storage abstraction — resolves inline vs. MinIO transparently. */
export interface PayloadStorageRepository {
  /** Store bytes to object storage and return the object key. */
  putObject(key: string, data: Buffer, contentType: string): Promise<string>;
  /** Fetch bytes from object storage by key. */
  getObject(key: string): Promise<Buffer>;
  /** Delete an object from object storage. */
  removeObject(key: string): Promise<void>;
  /** Resolve a payload from its descriptor (inline or object storage). */
  resolve(descriptor: PayloadDescriptor): Promise<Buffer>;
}

/**
 * Idempotency fast-path (Redis). The durable audit copy lives in
 * webhook_events; this is the SETNX dedup used on the ingest hot path.
 */
export interface IdempotencyStore {
  /**
   * Atomically claim a key for an event. Returns the existing event id if the
   * key was already seen (duplicate), otherwise stores `eventId` and returns null.
   */
  checkAndSet(scope: string, key: string, eventId: Uuid, ttlSeconds: number): Promise<Uuid | null>;
  /**
   * Release a previously claimed idempotency key only if it still points to `eventId`.
   * Prevents poisoned keys when downstream validation/quota/signature checks reject.
   */
  release(scope: string, key: string, eventId: Uuid): Promise<void>;
}

/** Live rate/quota limiting (Redis-backed). */
export interface RateLimiter {
  /** Returns true if the action is allowed within the current window. */
  check(scope: string, limit: number, windowSeconds: number): Promise<boolean>;
}

/** A single delivery task placed on the queue and consumed by the worker. */
export type DeliveryJobData = {
  eventId: Uuid;
  eventCreatedAt: string;
  endpointId: number | null;
  destinationId: number;
  subscriptionId: number | null;
  /** Attempt id/created_at pre-allocated by the producer (used for the composite PK). */
  attemptId: Uuid;
  attemptCreatedAt: string;
  attemptNumber: number;
  isReplay: boolean;
  /** When replaying, the original attempt this replay descends from. */
  replayParentAttemptId: Uuid | null;
};

export interface DeliveryQueue {
  enqueue(job: DeliveryJobData, delayMs?: number): Promise<void>;
  close(): Promise<void>;
}

export interface Clock {
  now(): Date;
}

export interface Logger {
  info(message: string, meta?: unknown): void;
  warn(message: string, meta?: unknown): void;
  error(message: string, meta?: unknown): void;
}
