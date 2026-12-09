import { Redis, type RedisOptions } from 'ioredis';
import { config } from '../../config';

export type RedisClient = Redis;

/** ioredis connection options for plain Redis clients. */
export function redisOptions(): RedisOptions {
  return {
    host: config.redis.host,
    port: config.redis.port,
    password: config.redis.password || undefined,
    lazyConnect: false,
    maxRetriesPerRequest: 3,
  };
}

/** Connection options for BullMQ (requires maxRetriesPerRequest: null). */
export function bullMqConnection(): RedisOptions {
  return {
    host: config.redis.host,
    port: config.redis.port,
    password: config.redis.password || undefined,
    maxRetriesPerRequest: null,
  };
}

export function createRedis(): RedisClient {
  return new Redis(redisOptions());
}
