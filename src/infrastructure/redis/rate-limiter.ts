import type { RateLimiter } from '../../domain/ports/infrastructure';
import type { RedisClient } from './client';

/**
 * Fixed-window rate limiter backed by Redis INCR + EXPIRE. Simple and adequate
 * for per-tenant/per-destination limits; a sliding-window/token-bucket variant
 * can be swapped in behind the same RateLimiter interface.
 */
export class RedisRateLimiter implements RateLimiter {
  constructor(private readonly redis: RedisClient) {}

  private key(scope: string, windowSeconds: number, bucket: number): string {
    const windowMs = windowSeconds * 1000;
    return `rl:{${scope}}:${Math.floor(Date.now() / windowMs / bucket)}`;
  }

  async check(scope: string, limit: number, windowSeconds: number): Promise<boolean> {
    if (limit <= 0) return false;
    const key = this.key(scope, windowSeconds, Math.max(1, Math.floor(limit / 10)));
    const count = await this.redis.incr(key);
    if (count === 1) {
      await this.redis.expire(key, windowSeconds + 1);
    }
    return count <= limit;
  }
}
