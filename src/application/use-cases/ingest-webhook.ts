import { config } from '../../config';
import type { Endpoint, SignatureStatus } from '../../domain/entities';
import type { DeliveryQueue, IdempotencyStore, Logger, RateLimiter } from '../../domain/ports/infrastructure';
import type {
  EndpointRepository,
  PlanRepository,
  SubscriptionRepository,
  TenantRepository,
  TenantSubscriptionRepository,
  WebhookEventRepository,
} from '../../domain/ports/repositories';
import {
  AppError,
  ForbiddenError,
  NotFoundError,
  RateLimitedError,
  SignatureError,
  ValidationError,
} from '../../lib/errors';
import { nowUtc6, toMySqlUtc6 } from '../../lib/datetime';
import { uuidv7, type Uuid } from '../../lib/uuid';
import { PayloadManager } from '../services/payload-manager';
import { QuotaService } from '../services/quota';
import { SecretCipher } from '../services/secret-cipher';
import { SigningService } from '../services/signing';

export type IngestInput = {
  endpointKey: string;
  method: string;
  headers: Record<string, string | string[] | undefined>;
  body: Buffer;
  sourceIp: string | null;
};

export type IngestResult = {
  eventId: Uuid;
  duplicate: boolean;
  signatureStatus: SignatureStatus;
  queuedDeliveries: number;
};

/** Inbound webhook ingestion: verify, dedupe, store, and enqueue deliveries. */
export class IngestWebhookUseCase {
  constructor(
    private readonly endpoints: EndpointRepository,
    private readonly tenants: TenantRepository,
    private readonly plans: PlanRepository,
    private readonly subscriptions: SubscriptionRepository,
    private readonly events: WebhookEventRepository,
    private readonly signing: SigningService,
    private readonly cipher: SecretCipher,
    private readonly payloads: PayloadManager,
    private readonly quota: QuotaService,
    private readonly idempotency: IdempotencyStore,
    private readonly rateLimiter: RateLimiter,
    private readonly queue: DeliveryQueue,
    private readonly logger: Logger,
    private readonly tenantSubscriptions?: TenantSubscriptionRepository,
  ) {}

  async execute(input: IngestInput): Promise<IngestResult> {
    const endpoint = await this.endpoints.findByKey(input.endpointKey);
    if (!endpoint || endpoint.status !== 'active') {
      throw new NotFoundError('Unknown or inactive endpoint');
    }

    const tenant = await this.tenants.findById(endpoint.tenantId);
    if (!tenant) throw new NotFoundError('Tenant not found');
    if (tenant.status !== 'active') {
      throw new ForbiddenError('Tenant is not active');
    }

    if (this.tenantSubscriptions) {
      const billingSub = await this.tenantSubscriptions.findByTenantId(tenant.id);
      if (
        billingSub &&
        (billingSub.billingStatus === 'canceled' || billingSub.billingStatus === 'past_due')
      ) {
        throw new ForbiddenError(`Tenant subscription is ${billingSub.billingStatus}`);
      }
    }

    const deadlineAt = endpoint.ingestTimeoutMs > 0 ? Date.now() + endpoint.ingestTimeoutMs : null;
    const assertWithinTimeout = (): void => {
      if (deadlineAt !== null && Date.now() > deadlineAt) {
        throw new AppError('Ingest timeout exceeded', 'TIMEOUT', 504);
      }
    };

    const plan = tenant.planId ? await this.plans.findById(tenant.planId) : null;
    const effectiveQuota = this.quota.resolveEffectiveQuotas(tenant, plan);

    // 1. Tenant-level rate limit (tenant override -> plan ceiling).
    const tenantRps = effectiveQuota.rateLimitRps;
    if (!(await this.rateLimiter.check(`tenant:${tenant.id}`, tenantRps, 1))) {
      throw new RateLimitedError();
    }

    // 2. Idempotency fast-path (Redis SETNX) with durable DB fallback (idx_ev_endpoint_idem_time).
    const idempotencyKey = this.extractIdempotencyKey(endpoint, input.headers);
    const idempotencyScope = `tenant:${tenant.id}:endpoint:${endpoint.id}`;
    const eventId = uuidv7();
    let idempotencyClaimed = false;
    let uploadedObjectKey: string | null = null;

    if (idempotencyKey) {
      let existing: Uuid | null = null;
      try {
        existing = await this.idempotency.checkAndSet(
          idempotencyScope,
          idempotencyKey,
          eventId,
          config.idempotency.ttlSeconds,
        );
        if (!existing) {
          idempotencyClaimed = true;
        }
      } catch (err) {
        this.logger.warn('redis idempotency check failed, falling back to MySQL', {
          endpointId: endpoint.id,
          error: err instanceof Error ? err.message : String(err),
        });
      }
      if (!existing) {
        const sinceUtc6 = toMySqlUtc6(new Date(Date.now() - config.idempotency.ttlSeconds * 1000));
        const durableExisting = await this.events.findByEndpointIdempotencyKey(
          endpoint.id,
          idempotencyKey,
          sinceUtc6,
        );
        if (durableExisting) {
          if (idempotencyClaimed) {
            await this.idempotency.release(idempotencyScope, idempotencyKey, eventId).catch(() => undefined);
            idempotencyClaimed = false;
          }
          existing = durableExisting.id;
        }
      }
      if (existing) {
        return { eventId: existing, duplicate: true, signatureStatus: 'skipped', queuedDeliveries: 0 };
      }
    }

    const releaseIdempotency = async (): Promise<void> => {
      if (!idempotencyClaimed || !idempotencyKey) return;
      idempotencyClaimed = false;
      try {
        await this.idempotency.release(idempotencyScope, idempotencyKey, eventId);
      } catch (releaseErr) {
        this.logger.warn('failed to release redis idempotency key', {
          endpointId: endpoint.id,
          error: releaseErr instanceof Error ? releaseErr.message : String(releaseErr),
        });
      }
    };

    try {
      // 3. Monthly event quota guard (after idempotency so duplicates are not penalized).
      await this.quota.assertWithinMonthlyEventQuota(tenant, plan);

      // 4. Signature verification (quarantine & reject invalid signatures explicitly).
      const signatureStatus = await this.verifySignature(endpoint, input.headers, input.body);

      // 5. Payload size & JSON structure guard (endpoint + plan ceiling).
      const maxPayloadBytes = Math.min(endpoint.maxPayloadBytes, effectiveQuota.maxPayloadBytes);
      if (input.body.length > maxPayloadBytes) {
        throw new ValidationError('Payload exceeds max_payload_bytes');
      }
      const contentType = this.headerString(input.headers, 'content-type') ?? 'application/octet-stream';
      if (signatureStatus === 'failed') {
        throw new SignatureError('Signature verification failed');
      }
      if (this.isJsonContentType(contentType)) {
        const jsonCheck = this.payloads.validateJson(input.body, maxPayloadBytes);
        if (!jsonCheck.valid) {
          throw new ValidationError(jsonCheck.error ?? 'Malformed JSON payload');
        }
      }

      // 6. Payload storage (inline vs MinIO).
      assertWithinTimeout();
      const prepared = await this.payloads.prepare(eventId, input.body, contentType);
      uploadedObjectKey = prepared.objectKey;

      const createdAt = nowUtc6();
      const subs = await this.subscriptions.listActiveByEndpoint(endpoint.id);

      // 7. Persist the event.
      assertWithinTimeout();
      await this.events.create({
        id: eventId,
        tenantId: tenant.id,
        endpointId: endpoint.id,
        direction: 'inbound',
        type: this.headerString(input.headers, 'x-event-type'),
        idempotencyKey,
        headers: input.headers,
        metadata: { method: input.method, sourceIp: input.sourceIp, contentType },
        payload: prepared.inline,
        storageDriver: prepared.driver,
        objectKey: prepared.objectKey,
        payloadSizeBytes: prepared.sizeBytes,
        payloadHash: prepared.hash,
        payloadContentType: contentType,
        signatureStatus,
        verificationError: null,
        status: subs.length > 0 ? 'queued' : 'received',
        createdAt,
      });
      // Event durably persisted: keep idempotency lock and object storage entry.
      idempotencyClaimed = false;
      uploadedObjectKey = null;

      // 8. Enqueue one delivery job per active subscription (attempt #1), tracking partial failures.
      let queuedDeliveries = 0;
      let enqueueFailures = 0;
      for (const sub of subs) {
        try {
          await this.queue.enqueue({
            eventId,
            eventCreatedAt: createdAt,
            endpointId: endpoint.id,
            destinationId: sub.destinationId,
            subscriptionId: sub.id,
            attemptId: uuidv7(),
            attemptCreatedAt: nowUtc6(),
            attemptNumber: 1,
            isReplay: false,
            replayParentAttemptId: null,
          });
          queuedDeliveries++;
        } catch (enqueueErr) {
          enqueueFailures++;
          this.logger.error('failed to enqueue delivery job during ingest', {
            eventId,
            subscriptionId: sub.id,
            destinationId: sub.destinationId,
            error: enqueueErr instanceof Error ? enqueueErr.message : String(enqueueErr),
          });
        }
      }

      if (enqueueFailures > 0) {
        const reconciledStatus = queuedDeliveries > 0 ? 'partial' : 'failed';
        await this.events.updateStatus(eventId, createdAt, reconciledStatus).catch((statusErr) => {
          this.logger.error('failed to reconcile event status after enqueue failure', {
            eventId,
            reconciledStatus,
            error: statusErr instanceof Error ? statusErr.message : String(statusErr),
          });
        });
      }

      this.logger.info('ingested webhook event', {
        eventId,
        endpointId: endpoint.id,
        signatureStatus,
        queuedDeliveries,
        ...(enqueueFailures > 0 ? { enqueueFailures } : {}),
      });

      return { eventId, duplicate: false, signatureStatus, queuedDeliveries };
    } catch (err) {
      await releaseIdempotency();
      if (uploadedObjectKey) {
        try {
          await this.payloads.remove(uploadedObjectKey);
        } catch (cleanupErr) {
          this.logger.warn('failed to clean up orphaned MinIO payload object', {
            objectKey: uploadedObjectKey,
            error: cleanupErr instanceof Error ? cleanupErr.message : String(cleanupErr),
          });
        }
      }
      throw err;
    }
  }

  private extractIdempotencyKey(endpoint: Endpoint, headers: IngestInput['headers']): string | null {
    if (!endpoint.idempotencyHeader) return null;
    const value = headers[endpoint.idempotencyHeader.toLowerCase()];
    if (!value) return null;
    return Array.isArray(value) ? value[0] : value;
  }

  private async verifySignature(
    endpoint: Endpoint,
    headers: IngestInput['headers'],
    body: Buffer,
  ): Promise<SignatureStatus> {
    if (endpoint.signingAlgorithm === 'none') return 'not_required';
    if (!endpoint.signingSecretEnc || !endpoint.signatureHeader) return 'failed';

    const raw = headers[endpoint.signatureHeader.toLowerCase()];
    const rawHeaderVal = Array.isArray(raw) ? raw[0] : raw;
    if (!rawHeaderVal) return 'failed';

    const vcfg =
      endpoint.verificationConfig && typeof endpoint.verificationConfig === 'object'
        ? (endpoint.verificationConfig as {
            signaturePrefix?: unknown;
            encoding?: unknown;
            timestampHeader?: unknown;
            toleranceSeconds?: unknown;
          })
        : null;

    if (vcfg?.timestampHeader && typeof vcfg.timestampHeader === 'string') {
      const tsRaw = this.headerString(headers, vcfg.timestampHeader.toLowerCase());
      const tsSec = tsRaw ? Number.parseInt(tsRaw, 10) : Number.NaN;
      const tolerance =
        typeof vcfg.toleranceSeconds === 'number' && vcfg.toleranceSeconds > 0
          ? vcfg.toleranceSeconds
          : 300;
      if (!Number.isFinite(tsSec) || Math.abs(Math.floor(Date.now() / 1000) - tsSec) > tolerance) {
        return 'failed';
      }
    }

    let sigStr = String(rawHeaderVal).trim();
    if (typeof vcfg?.signaturePrefix === 'string' && vcfg.signaturePrefix.length > 0) {
      if (!sigStr.startsWith(vcfg.signaturePrefix)) return 'failed';
      sigStr = sigStr.slice(vcfg.signaturePrefix.length);
    }

    const encoding: BufferEncoding = vcfg?.encoding === 'base64' ? 'base64' : 'hex';

    let secret: Buffer;
    try {
      secret = this.cipher.decrypt(endpoint.signingSecretEnc);
    } catch {
      return 'failed';
    }

    const signature = Buffer.from(sigStr, encoding);
    return this.signing.verify(endpoint.signingAlgorithm, secret, signature, body)
      ? 'verified'
      : 'failed';
  }

  private isJsonContentType(contentType: string): boolean {
    const mime = contentType.split(';', 1)[0].trim().toLowerCase();
    return mime === 'application/json' || mime.endsWith('+json');
  }

  private headerString(headers: IngestInput['headers'], name: string): string | null {
    const v = headers[name];
    if (!v) return null;
    return Array.isArray(v) ? v[0] : v;
  }
}
