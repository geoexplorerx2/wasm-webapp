import { assertSecurityConfig, config } from './config';
import { createPool, closePool, type DbPool } from './infrastructure/db/connection';
import { MySqlPlanRepository } from './infrastructure/db/repositories/plan.repository';
import { MySqlTenantRepository } from './infrastructure/db/repositories/tenant.repository';
import { MySqlApiKeyRepository } from './infrastructure/db/repositories/api-key.repository';
import { MySqlEndpointRepository } from './infrastructure/db/repositories/endpoint.repository';
import { MySqlDestinationRepository } from './infrastructure/db/repositories/destination.repository';
import { MySqlSubscriptionRepository } from './infrastructure/db/repositories/subscription.repository';
import { MySqlRuleRepository } from './infrastructure/db/repositories/rule.repository';
import { MySqlWebhookEventRepository } from './infrastructure/db/repositories/webhook-event.repository';
import { MySqlDeliveryAttemptRepository } from './infrastructure/db/repositories/delivery-attempt.repository';
import { MySqlDeadLetterRepository } from './infrastructure/db/repositories/dead-letter.repository';
import { MySqlUserRepository } from './infrastructure/db/repositories/user.repository';
import { MySqlUserSessionRepository } from './infrastructure/db/repositories/user-session.repository';
import { MySqlTenantSubscriptionRepository } from './infrastructure/db/repositories/tenant-subscription.repository';
import { createRedis, bullMqConnection, type RedisClient } from './infrastructure/redis/client';
import { RedisIdempotencyStore } from './infrastructure/redis/idempotency-store';
import { RedisRateLimiter } from './infrastructure/redis/rate-limiter';
import { MinioPayloadStorage } from './infrastructure/storage/minio-payload-storage';
import { BullMqDeliveryQueue } from './infrastructure/queue/delivery-queue';
import { createComputeAdapter } from './infrastructure/compute';
import { SecretCipher } from './application/services/secret-cipher';
import { SigningService } from './application/services/signing';
import { RuleEvaluator } from './application/services/rule-evaluator';
import { ConfigResolution } from './application/services/config-resolution';
import { PayloadManager } from './application/services/payload-manager';
import { QuotaService } from './application/services/quota';
import { RegionalPricingService } from './application/services/regional-pricing';
import { ApiKeyAuthService } from './application/services/api-key-auth';
import { SessionAuthService } from './application/services/session-auth';
import { SimulatedRegionalBillingGateway } from './application/services/billing-gateway';
import { IngestWebhookUseCase } from './application/use-cases/ingest-webhook';
import { ProcessDeliveryUseCase } from './application/use-cases/process-delivery';
import { ReplayDeadLetterUseCase } from './application/use-cases/replay-dead-letter';
import { DiscardDeadLetterUseCase } from './application/use-cases/discard-dead-letter';
import type { ComputeAdapter } from './domain/ports/compute';
import type { Clock, Logger } from './domain/ports/infrastructure';

export class ConsoleLogger implements Logger {
  info(message: string, meta?: unknown): void {
    // eslint-disable-next-line no-console
    console.log('[info]', message, meta ?? '');
  }
  warn(message: string, meta?: unknown): void {
    // eslint-disable-next-line no-console
    console.warn('[warn]', message, meta ?? '');
  }
  error(message: string, meta?: unknown): void {
    // eslint-disable-next-line no-console
    console.error('[error]', message, meta ?? '');
  }
}

export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}

export type AppContext = {
  pool: DbPool;
  redis: RedisClient;
  compute: ComputeAdapter;
  queue: BullMqDeliveryQueue;
  logger: Logger;
  repos: {
    plans: MySqlPlanRepository;
    tenants: MySqlTenantRepository;
    apiKeys: MySqlApiKeyRepository;
    endpoints: MySqlEndpointRepository;
    destinations: MySqlDestinationRepository;
    subscriptions: MySqlSubscriptionRepository;
    rules: MySqlRuleRepository;
    events: MySqlWebhookEventRepository;
    attempts: MySqlDeliveryAttemptRepository;
    deadLetters: MySqlDeadLetterRepository;
    users: MySqlUserRepository;
    userSessions: MySqlUserSessionRepository;
    tenantSubscriptions: MySqlTenantSubscriptionRepository;
  };
  services: {
    apiKeyAuth: ApiKeyAuthService;
    sessionAuth: SessionAuthService;
    billing: SimulatedRegionalBillingGateway;
    quota: QuotaService;
    pricing: RegionalPricingService;
    cipher: SecretCipher;
  };
  useCases: {
    ingest: IngestWebhookUseCase;
    processDelivery: ProcessDeliveryUseCase;
    replayDeadLetter: ReplayDeadLetterUseCase;
    discardDeadLetter: DiscardDeadLetterUseCase;
  };
  close(): Promise<void>;
};

/** Composition root — wires all adapters into the application use cases. */
export async function bootstrap(): Promise<AppContext> {
  assertSecurityConfig();
  const pool = createPool();
  const redis = createRedis();
  const logger = new ConsoleLogger();
  const compute = await createComputeAdapter(config.wasm.enabled ? config.wasm.path : null);

  const cipher = new SecretCipher(config.security.masterKey, config.security.secretKeyId);
  const storage = new MinioPayloadStorage();

  const plans = new MySqlPlanRepository(pool);
  const tenants = new MySqlTenantRepository(pool);
  const apiKeys = new MySqlApiKeyRepository(pool);
  const endpoints = new MySqlEndpointRepository(pool);
  const destinations = new MySqlDestinationRepository(pool);
  const subscriptions = new MySqlSubscriptionRepository(pool);
  const rules = new MySqlRuleRepository(pool);
  const events = new MySqlWebhookEventRepository(pool);
  const attempts = new MySqlDeliveryAttemptRepository(pool);
  const deadLetters = new MySqlDeadLetterRepository(pool);
  const users = new MySqlUserRepository(pool);
  const userSessions = new MySqlUserSessionRepository(pool);
  const tenantSubscriptions = new MySqlTenantSubscriptionRepository(pool);

  const idempotency = new RedisIdempotencyStore(redis);
  const rateLimiter = new RedisRateLimiter(redis);
  const queue = new BullMqDeliveryQueue(config.queue.deliveryQueueName, bullMqConnection());

  const signing = new SigningService(compute);
  const ruleEvaluator = new RuleEvaluator(compute);
  const resolution = new ConfigResolution();
  const payloadManager = new PayloadManager(storage, compute, config.payload.inlineThresholdBytes, 'events');
  const quota = new QuotaService(endpoints, destinations, events, tenantSubscriptions);
  const pricing = new RegionalPricingService();
  const apiKeyAuth = new ApiKeyAuthService(apiKeys, tenants, compute);
  const sessionAuth = new SessionAuthService(users, userSessions, tenants, compute);
  const billing = new SimulatedRegionalBillingGateway();

  const ingest = new IngestWebhookUseCase(
    endpoints,
    tenants,
    plans,
    subscriptions,
    events,
    signing,
    cipher,
    payloadManager,
    quota,
    idempotency,
    rateLimiter,
    queue,
    logger,
    tenantSubscriptions,
  );

  const processDelivery = new ProcessDeliveryUseCase(
    destinations,
    subscriptions,
    tenants,
    plans,
    rules,
    events,
    attempts,
    deadLetters,
    storage,
    signing,
    cipher,
    ruleEvaluator,
    resolution,
    rateLimiter,
    queue,
    logger,
  );

  const replayDeadLetter = new ReplayDeadLetterUseCase(deadLetters, events, queue, logger);
  const discardDeadLetter = new DiscardDeadLetterUseCase(deadLetters, logger);

  return {
    pool,
    redis,
    compute,
    queue,
    logger,
    repos: {
      plans,
      tenants,
      apiKeys,
      endpoints,
      destinations,
      subscriptions,
      rules,
      events,
      attempts,
      deadLetters,
      users,
      userSessions,
      tenantSubscriptions,
    },
    services: { apiKeyAuth, sessionAuth, billing, quota, pricing, cipher },
    useCases: { ingest, processDelivery, replayDeadLetter, discardDeadLetter },
    async close() {
      await queue.close();
      await redis.quit();
      await closePool(pool);
    },
  };
}

let appPromise: Promise<AppContext> | null = null;

/** Lazily-created singleton for long-lived server processes (e.g. API routes). */
export function getApp(): Promise<AppContext> {
  if (!appPromise) {
    appPromise = bootstrap().catch((err) => {
      appPromise = null;
      throw err;
    });
  }
  return appPromise;
}
