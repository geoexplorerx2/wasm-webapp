import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { PayloadManager } from '../src/application/services/payload-manager';
import { QuotaService } from '../src/application/services/quota';
import { SecretCipher } from '../src/application/services/secret-cipher';
import { SigningService } from '../src/application/services/signing';
import { DiscardDeadLetterUseCase } from '../src/application/use-cases/discard-dead-letter';
import { IngestWebhookUseCase } from '../src/application/use-cases/ingest-webhook';
import { ReplayDeadLetterUseCase } from '../src/application/use-cases/replay-dead-letter';
import type { DeadLetterEvent, Endpoint, Subscription, Tenant, WebhookEvent } from '../src/domain/entities';
import type {
  DeliveryJobData,
  DeliveryQueue,
  IdempotencyStore,
  Logger,
  PayloadStorageRepository,
  RateLimiter,
} from '../src/domain/ports/infrastructure';
import { DEFAULT_QUOTA_LIMITS } from '../src/domain/value-objects';
import { NodeCryptoComputeAdapter } from '../src/infrastructure/compute/node-compute-adapter';
import { ConflictError, SignatureError } from '../src/lib/errors';

const noopLogger: Logger = {
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
};

describe('IngestWebhookUseCase and DLQ replay/discard reliability', () => {
  it('releases Redis idempotency key and rejects invalid HMAC signature (supports prefix + base64 + timestamp)', async () => {
    const compute = new NodeCryptoComputeAdapter();
    const cipher = new SecretCipher('unit-test-master-key-12345', 'test-kid');
    const signing = new SigningService(compute);
    const secret = Buffer.from('top-secret');
    const released: string[] = [];
    const claimed = new Map<string, string>();
    const enqueued: DeliveryJobData[] = [];
    const events: WebhookEvent[] = [];

    const endpoint: Endpoint = {
      id: 1,
      tenantId: 10,
      name: 'ep',
      endpointKey: 'epkey123',
      status: 'active',
      signingAlgorithm: 'hmac-sha256',
      signingSecretEnc: cipher.encrypt(secret),
      signingSecretKid: 'test-kid',
      signatureHeader: 'x-sig',
      verificationConfig: {
        signaturePrefix: 'sha256=',
        encoding: 'base64',
        timestampHeader: 'x-ts',
        toleranceSeconds: 300,
      },
      idempotencyHeader: 'idempotency-key',
      maxPayloadBytes: 1024,
      ingestTimeoutMs: 5000,
      metadata: null,
      createdAt: '2026-12-22 00:00:00.000000',
      updatedAt: '2026-12-22 00:00:00.000000',
    };

    const tenant: Tenant = {
      id: 10,
      ulid: '01TESTTENANT00000000000000',
      name: 'Test',
      slug: 'test',
      planId: null,
      status: 'active',
      locale: 'en_US',
      timezone: 'UTC',
      quotaLimits: DEFAULT_QUOTA_LIMITS,
      metadata: null,
      deletedAt: null,
      createdAt: '2026-12-22 00:00:00.000000',
      updatedAt: '2026-12-22 00:00:00.000000',
    };

    const storage: PayloadStorageRepository = {
      putObject: async (k) => k,
      getObject: async () => Buffer.alloc(0),
      removeObject: async () => undefined,
      resolve: async (d) => d.inline ?? Buffer.alloc(0),
    };
    const idempotency: IdempotencyStore = {
      checkAndSet: async (scope, key, eventId) => {
        const full = `${scope}:${key}`;
        if (claimed.has(full)) return claimed.get(full)!;
        claimed.set(full, eventId);
        return null;
      },
      release: async (scope, key, eventId) => {
        const full = `${scope}:${key}`;
        if (claimed.get(full) === eventId) {
          claimed.delete(full);
          released.push(full);
        }
      },
    };
    const rateLimiter: RateLimiter = { check: async () => true };
    const queue: DeliveryQueue = {
      enqueue: async (job) => {
        enqueued.push(job);
      },
      close: async () => undefined,
    };

    const eventsRepo = {
      create: async (ev: WebhookEvent) => {
        events.push(ev);
      },
      findById: async () => null,
      findByEndpointIdempotencyKey: async () => null,
      listByTenant: async () => [],
      updateStatus: async () => undefined,
      countByTenantInRange: async () => 0,
    };

    const useCase = new IngestWebhookUseCase(
      { findByKey: async () => endpoint } as never,
      { findById: async () => tenant } as never,
      { findById: async () => null } as never,
      { listActiveByEndpoint: async () => [] as Subscription[] } as never,
      eventsRepo,
      signing,
      cipher,
      new PayloadManager(storage, compute, 262_144, 'events'),
      new QuotaService(
        { countActiveByTenant: async () => 0 } as never,
        { countActiveByTenant: async () => 0 } as never,
        eventsRepo,
      ),
      idempotency,
      rateLimiter,
      queue,
      noopLogger,
    );

    const body = Buffer.from('{"hello":"world"}');
    const ts = String(Math.floor(Date.now() / 1000));

    // Invalid signature must throw SignatureError AND release the Redis idempotency key.
    await assert.rejects(
      () =>
        useCase.execute({
          endpointKey: 'epkey123',
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'idempotency-key': 'idem-1',
            'x-sig': 'sha256=invalid',
            'x-ts': ts,
          },
          body,
          sourceIp: '127.0.0.1',
        }),
      SignatureError,
    );
    assert.equal(released.length, 1);
    assert.equal(events.length, 0);
    assert.equal(enqueued.length, 0);

    // Retry with the same idempotency key and valid prefixed base64 HMAC must succeed.
    const validSig = signing.sign('hmac-sha256', secret, body).toString('base64');
    const res = await useCase.execute({
      endpointKey: 'epkey123',
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'idempotency-key': 'idem-1',
        'x-sig': `sha256=${validSig}`,
        'x-ts': ts,
      },
      body,
      sourceIp: '127.0.0.1',
    });
    assert.equal(res.duplicate, false);
    assert.equal(res.signatureStatus, 'verified');
    assert.equal(events.length, 1);
  });

  it('reverts DLQ status when replay enqueue fails and enforces atomic conflict checks', async () => {
    const dlqCreatedAt = '2026-12-22 01:00:00.000000';
    const eventCreatedAt = '2026-12-22 00:59:00.000000';
    const dlq: DeadLetterEvent = {
      id: '0123456789abcdef0123456789abcdef',
      tenantId: 10,
      eventId: 'abcdef0123456789abcdef0123456789',
      endpointId: 1,
      destinationId: 2,
      subscriptionId: 3,
      lastAttemptId: null,
      attemptsCount: 5,
      errorClass: 'http_5xx',
      errorMessage: 'HTTP 503',
      status: 'pending',
      replayedAt: null,
      replayAttemptId: null,
      createdAt: dlqCreatedAt,
    };

    const hintsSeen: Array<string | undefined> = [];
    let reverted = false;

    const dlqRepo = {
      findById: async (_id: string, createdAt?: string) => {
        hintsSeen.push(createdAt);
        return dlq;
      },
      markReplayed: async () => {
        if (dlq.status !== 'pending') return false;
        dlq.status = 'replayed';
        return true;
      },
      revertReplay: async () => {
        dlq.status = 'pending';
        reverted = true;
        return true;
      },
      markDiscarded: async () => {
        if (dlq.status !== 'pending') return false;
        dlq.status = 'discarded';
        return true;
      },
    };
    const eventRepo = {
      findById: async (_id: string, createdAt?: string) => {
        hintsSeen.push(createdAt);
        return { id: dlq.eventId, createdAt: eventCreatedAt };
      },
      updateStatus: async () => undefined,
    };

    const failingQueue: DeliveryQueue = {
      enqueue: async () => {
        throw new Error('redis down');
      },
      close: async () => undefined,
    };

    const replay = new ReplayDeadLetterUseCase(dlqRepo as never, eventRepo as never, failingQueue, noopLogger);
    await assert.rejects(() =>
      replay.execute(dlq.id, 10, { deadLetterCreatedAt: dlqCreatedAt, eventCreatedAt }),
    );
    assert.equal(reverted, true);
    assert.equal(dlq.status, 'pending');
    assert.deepEqual(hintsSeen, [dlqCreatedAt, eventCreatedAt]);

    const discard = new DiscardDeadLetterUseCase(dlqRepo as never, noopLogger);
    const d1 = await discard.execute(dlq.id, 10, { deadLetterCreatedAt: dlqCreatedAt });
    assert.equal(d1.status, 'discarded');
    await assert.rejects(() => discard.execute(dlq.id, 10, { deadLetterCreatedAt: dlqCreatedAt }), ConflictError);
  });
});
