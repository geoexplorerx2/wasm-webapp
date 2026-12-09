import type { Uuid } from '../../lib/uuid';
import type { IdempotencyStore } from '../../domain/ports/infrastructure';
import type { RedisClient } from './client';

/**
 * Redis fast-path idempotency via SET NX EX. The durable audit copy is the
 * webhook_events table; this key only guards the hot path within the TTL.
 */
export class RedisIdempotencyStore implements IdempotencyStore {
  constructor(private readonly redis: RedisClient) {}

  private key(scope: string, key: string): string {
    return `idem:{${scope}}:${key}`;
  }

  async checkAndSet(scope: string, key: string, eventId: Uuid, ttlSeconds: number): Promise<Uuid | null> {
    const result = await this.redis.set(this.key(scope, key), eventId, 'EX', ttlSeconds, 'NX');
    // SET ... NX returns 'OK' when the key was set, or null when it already existed.
    if (result === 'OK') return null;

    const existing = await this.redis.get(this.key(scope, key));
    return existing ?? null;
  }
}
