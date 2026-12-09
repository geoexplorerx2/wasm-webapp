import { config } from '../../config';
import type { Endpoint, SignatureStatus } from '../../domain/entities';
import type { DeliveryQueue, IdempotencyStore, Logger, RateLimiter } from '../../domain/ports/infrastructure';
import type {
  EndpointRepository,
  PlanRepository,
  SubscriptionRepository,
  TenantRepository,
  WebhookEventRepository,
} from '../../domain/ports/repositories';
import { ForbiddenError, NotFoundError, RateLimitedError, ValidationError } from '../../lib/errors';
import { nowUtc6 } from '../../lib/datetime';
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

    const plan = tenant.planId ? await this.plans.findById(tenant.planId) : null;
    const effectiveQuota = this.quota.resolveEffectiveQuotas(tenant, plan);

    // 1. Tenant-level rate limit (tenant override -> plan ceiling).
    const tenantRps = effectiveQuota.rateLimitRps;
    if (!(await this.rateLimiter.check(`tenant:${tenant.id}`, tenantRps, 1))) {
      throw new RateLimitedError();
    }

    // 2. Idempotency fast-path (Redis SETNX).
    const idempotencyKey = this.extractIdempotencyKey(endpoint, input.headers);
    const eventId = uuidv7();
    if (idempotencyKey) {
      const scope = `tenant:${tenant.id}:endpoint:${endpoint.id}`;
      const existing = await this.idempotency.checkAndSet(
        scope,
        idempotencyKey,
        eventId,
        config.idempotency.ttlSeconds,
      );
      if (existing) {
        return { eventId: existing, duplicate: true, signatureStatus: 'skipped', queuedDeliveries: 0 };
      }
    }

    // 3. Monthly event quota guard (after idempotency so duplicates are not penalized).
    await this.quota.assertWithinMonthlyEventQuota(tenant, plan);

    // 4. Signature verification.
    const signatureStatus = await this.verifySignature(endpoint, input.headers, input.body);

    // 5. Payload size & JSON structure guard (endpoint + plan ceiling).
    const maxPayloadBytes = Math.min(endpoint.maxPayloadBytes, effectiveQuota.maxPayloadBytes);
    if (input.body.length > maxPayloadBytes) {
      throw new ValidationError('Payload exceeds max_payload_bytes');
    }
    const contentType = this.headerString(input.headers, 'content-type') ?? 'application/octet-stream';
    if (this.isJsonContentType(contentType)) {
      const jsonCheck = this.payloads.validateJson(input.body, maxPayloadBytes);
      if (!jsonCheck.valid) {
        throw new ValidationError(jsonCheck.error ?? 'Malformed JSON payload');
      }
    }

    // 6. Payload storage (inline vs MinIO).
    const prepared = await this.payloads.prepare(eventId, input.body, contentType);

    const createdAt = nowUtc6();
    const subs = await this.subscriptions.listActiveByEndpoint(endpoint.id);

    // 7. Persist the event.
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
      verificationError: signatureStatus === 'failed' ? 'Signature verification failed' : null,
      status: subs.length > 0 ? 'queued' : 'received',
      createdAt,
    });

    // 8. Enqueue one delivery job per active subscription (attempt #1).
    let queuedDeliveries = 0;
    for (const sub of subs) {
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
    }

    this.logger.info('ingested webhook event', {
      eventId,
      endpointId: endpoint.id,
      signatureStatus,
      queuedDeliveries,
    });

    return { eventId, duplicate: false, signatureStatus, queuedDeliveries };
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
    const signatureHex = Array.isArray(raw) ? raw[0] : raw;
    if (!signatureHex) return 'failed';

    let secret: Buffer;
    try {
      secret = this.cipher.decrypt(endpoint.signingSecretEnc);
    } catch {
      return 'failed';
    }

    const signature = Buffer.from(String(signatureHex), 'hex');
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
