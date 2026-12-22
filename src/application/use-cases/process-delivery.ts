import { config } from '../../config';
import type { DeliveryAttempt, Destination, ErrorClass, Subscription, WebhookEvent } from '../../domain/entities';
import type { DeliveryJobData, DeliveryQueue, Logger, PayloadStorageRepository, RateLimiter } from '../../domain/ports/infrastructure';
import type {
  DeadLetterRepository,
  DeliveryAttemptRepository,
  DestinationRepository,
  PlanRepository,
  RuleRepository,
  SubscriptionRepository,
  TenantRepository,
  WebhookEventRepository,
} from '../../domain/ports/repositories';
import { nowUtc6, toMySqlUtc6 } from '../../lib/datetime';
import { assertSafeDestinationUrl, safePinnedFetch } from '../../lib/ssrf';
import { uuidv7 } from '../../lib/uuid';
import { ConfigResolution } from '../services/config-resolution';
import { aggregateEventStatus } from '../services/event-status-aggregator';
import { computeBackoff, isRetryable } from '../services/retry-policy';
import { RuleEvaluator } from '../services/rule-evaluator';
import { SecretCipher } from '../services/secret-cipher';
import { SigningService } from '../services/signing';

/** Outbound delivery: filter, rate-limit, sign, send, record, and schedule retries/DLQ. */
export class ProcessDeliveryUseCase {
  constructor(
    private readonly destinations: DestinationRepository,
    private readonly subscriptions: SubscriptionRepository,
    private readonly tenants: TenantRepository,
    private readonly plans: PlanRepository,
    private readonly rules: RuleRepository,
    private readonly events: WebhookEventRepository,
    private readonly attempts: DeliveryAttemptRepository,
    private readonly deadLetters: DeadLetterRepository,
    private readonly payloads: PayloadStorageRepository,
    private readonly signing: SigningService,
    private readonly cipher: SecretCipher,
    private readonly rulesEval: RuleEvaluator,
    private readonly resolution: ConfigResolution,
    private readonly rateLimiter: RateLimiter,
    private readonly queue: DeliveryQueue,
    private readonly logger: Logger,
  ) {}

  async execute(job: DeliveryJobData): Promise<void> {
    const event = await this.events.findById(job.eventId, job.eventCreatedAt);
    if (!event) {
      this.logger.warn('event not found, skipping delivery', { eventId: job.eventId });
      return;
    }

    const destination = await this.destinations.findById(job.destinationId);
    if (!destination || destination.status !== 'active') {
      this.logger.warn('destination missing/inactive, skipping', { destinationId: job.destinationId });
      return;
    }

    const subscription = job.subscriptionId ? await this.subscriptions.findById(job.subscriptionId) : null;
    const tenant = await this.tenants.findById(destination.tenantId);
    const plan = tenant?.planId ? await this.plans.findById(tenant.planId) : null;

    const body = await this.payloads.resolve({
      driver: event.storageDriver,
      inline: event.payload,
      objectKey: event.objectKey,
    });

    const requestHeaders = this.buildBaseHeaders(destination, event.payloadContentType);
    const attempt = this.buildAttempt(job, destination, requestHeaders, body);
    await this.attempts.create(attempt);
    await this.syncEventStatus(event);

    const quota = tenant?.quotaLimits ?? plan?.quotaLimits;
    const maxPayloadBytes = quota
      ? Math.min(destination.maxPayloadBytes, quota.maxPayloadBytes)
      : destination.maxPayloadBytes;
    if (body.length > maxPayloadBytes) {
      await this.finishFailure(
        job,
        event,
        destination,
        subscription,
        'validation',
        'Payload exceeds destination/plan max_payload_bytes',
      );
      return;
    }

    const parsedPayload = this.rulesEval.parseContextPayload(body);

    // Filter rule (WASM-compatible seam; currently TS reference evaluator).
    const filterRuleId = this.resolution.resolveFilterRuleId(destination, subscription);
    if (filterRuleId) {
      const rule = await this.rules.findById(filterRuleId);
      if (rule) {
        const context = this.buildContext(event, parsedPayload);
        let passes = true;
        try {
          passes = this.rulesEval.evaluate(rule.expression, context);
        } catch (err) {
          this.logger.warn('filter rule evaluation failed, defaulting to pass', { ruleId: rule.id, err });
        }
        if (!passes) {
          await this.attempts.updateOutcome(job.attemptId, job.attemptCreatedAt, {
            status: 'skipped',
            completedAt: nowUtc6(),
          });
          await this.syncEventStatus(event);
          return;
        }
      }
    }

    // Validation rule (fails non-retryably -> dead-letter if it does not pass).
    const validationRuleId = this.resolution.resolveValidationRuleId(destination, subscription);
    if (validationRuleId) {
      const rule = await this.rules.findById(validationRuleId);
      if (rule) {
        const context = this.buildContext(event, parsedPayload);
        let valid = true;
        try {
          valid = this.rulesEval.evaluate(rule.expression, context);
        } catch (err) {
          this.logger.warn('validation rule evaluation failed', { ruleId: rule.id, err });
          valid = false;
        }
        if (!valid) {
          await this.finishFailure(job, event, destination, subscription, 'validation', 'Payload failed validation rule');
          return;
        }
      }
    }

    // Destination rate limit (subscription -> destination -> plan ceiling).
    const limit = this.resolution.resolveRateLimit(destination, subscription, plan);
    if (!(await this.rateLimiter.check(`dest:${destination.id}`, limit.requestsPerSecond, 1))) {
      await this.finishFailure(job, event, destination, subscription, 'rate_limited', 'Rate limited');
      return;
    }

    // Transform rule (subscription override -> destination column -> legacy metadata fallback).
    let outboundBody = body;
    const transformRuleId = this.resolution.resolveTransformRuleId(destination, subscription);
    if (transformRuleId && parsedPayload !== null) {
      const rule = await this.rules.findById(transformRuleId);
      if (rule && rule.kind === 'transform') {
        try {
          const transformed = this.rulesEval.applyTransform(rule.expression, parsedPayload);
          outboundBody = Buffer.from(JSON.stringify(transformed), 'utf8');
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Transform rule evaluation failed';
          this.logger.warn('transform rule evaluation failed', { ruleId: rule.id, error: msg });
          await this.finishFailure(job, event, destination, subscription, 'validation', msg);
          return;
        }
      }
    }

    // Sign outbound request explicitly; never silently send unsigned when signing is configured.
    try {
      this.applySignature(destination, outboundBody, requestHeaders);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Outbound signing failed';
      this.logger.error('outbound signing failed', { destinationId: destination.id, error: msg });
      await this.finishFailure(job, event, destination, subscription, 'signature', msg);
      return;
    }

    // SSRF guard: block private, loopback, link-local, and reserved destination hosts.
    try {
      await assertSafeDestinationUrl(destination.url);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Blocked destination URL';
      this.logger.warn('blocked outbound destination URL', { destinationId: destination.id, error: msg });
      await this.finishFailure(job, event, destination, subscription, 'validation', msg);
      return;
    }

    const started = Date.now();
    let statusCode: number | null = null;
    let errorClass: ErrorClass | null = null;
    let errorMessage: string | null = null;
    let responseHeaders: unknown = null;
    let responseBody: Buffer | null = null;

    try {
      const res = await safePinnedFetch(destination.url, {
        method: destination.method,
        headers: requestHeaders,
        body:
          destination.method === 'GET' || destination.method === 'HEAD'
            ? undefined
            : outboundBody,
        timeoutMs: destination.timeoutMs,
        maxRedirects: 3,
      });
      statusCode = res.status;
      responseHeaders = res.headers;
      responseBody = res.body.subarray(0, config.payload.snippetBytes);

      if (statusCode >= 200 && statusCode < 300) {
        errorClass = null;
      } else if (statusCode === 429) {
        errorClass = 'rate_limited';
        errorMessage = `HTTP ${statusCode}`;
      } else if (statusCode >= 500) {
        errorClass = 'http_5xx';
        errorMessage = `HTTP ${statusCode}`;
      } else {
        errorClass = 'http_4xx';
        errorMessage = `HTTP ${statusCode}`;
      }
    } catch (err) {
      errorClass = this.classifyTransportError(err);
      errorMessage = err instanceof Error ? err.message : String(err);
    }

    const latencyMs = Date.now() - started;

    if (errorClass === null) {
      await this.attempts.updateOutcome(job.attemptId, job.attemptCreatedAt, {
        status: 'success',
        responseStatusCode: statusCode,
        responseHeaders,
        responseBody,
        latencyMs,
        errorClass: 'none',
        completedAt: nowUtc6(),
      });
      await this.syncEventStatus(event);
      return;
    }

    await this.finishFailure(job, event, destination, subscription, errorClass, errorMessage, {
      statusCode,
      responseHeaders,
      responseBody,
      latencyMs,
    });
  }

  private async syncEventStatus(event: WebhookEvent): Promise<void> {
    const [attempts, activeSubs] = await Promise.all([
      this.attempts.listByEvent(event.id, event.createdAt),
      this.subscriptions.listActiveByEndpoint(event.endpointId),
    ]);
    const nextStatus = aggregateEventStatus(
      attempts,
      activeSubs.map((s) => s.destinationId),
      event.status,
    );
    if (nextStatus !== event.status) {
      await this.events.updateStatus(event.id, event.createdAt, nextStatus);
      event.status = nextStatus;
    }
  }

  private async finishFailure(
    job: DeliveryJobData,
    event: WebhookEvent,
    destination: Destination,
    subscription: Subscription | null,
    errorClass: ErrorClass,
    errorMessage: string | null,
    extra: { statusCode?: number | null; responseHeaders?: unknown; responseBody?: Buffer | null; latencyMs?: number } = {},
  ): Promise<void> {
    const policy = this.resolution.resolveRetryPolicy(destination, subscription);
    const retryable = isRetryable(policy, errorClass);
    const exhausted = job.attemptNumber >= policy.maxAttempts;
    const willRetry = retryable && !exhausted;
    const delay = willRetry ? computeBackoff(policy, job.attemptNumber + 1) : 0;
    const nextRetryAt = willRetry ? toMySqlUtc6(new Date(Date.now() + delay)) : null;

    await this.attempts.updateOutcome(job.attemptId, job.attemptCreatedAt, {
      status: willRetry ? 'failed' : 'dead_letter',
      responseStatusCode: extra.statusCode ?? null,
      responseHeaders: extra.responseHeaders ?? null,
      responseBody: extra.responseBody ?? null,
      latencyMs: extra.latencyMs ?? null,
      errorClass,
      errorMessage,
      retryable,
      nextRetryAt,
      completedAt: nowUtc6(),
    });

    if (willRetry) {
      await this.queue.enqueue(
        {
          eventId: job.eventId,
          eventCreatedAt: job.eventCreatedAt,
          endpointId: job.endpointId,
          destinationId: job.destinationId,
          subscriptionId: job.subscriptionId,
          attemptId: uuidv7(),
          attemptCreatedAt: nowUtc6(),
          attemptNumber: job.attemptNumber + 1,
          isReplay: false,
          replayParentAttemptId: null,
        },
        delay,
      );
      return;
    }

    await this.deadLetters.create({
      id: uuidv7(),
      tenantId: destination.tenantId,
      eventId: job.eventId,
      endpointId: job.endpointId,
      destinationId: job.destinationId,
      subscriptionId: job.subscriptionId,
      lastAttemptId: job.attemptId,
      attemptsCount: job.attemptNumber,
      errorClass,
      errorMessage,
      status: 'pending',
      replayedAt: null,
      replayAttemptId: null,
      createdAt: nowUtc6(),
    });
    await this.syncEventStatus(event);
    this.logger.warn('delivery dead-lettered', {
      eventId: job.eventId,
      destinationId: job.destinationId,
      errorClass,
    });
  }

  private buildAttempt(
    job: DeliveryJobData,
    destination: Destination,
    requestHeaders: Record<string, string>,
    body: Buffer,
  ): DeliveryAttempt {
    return {
      id: job.attemptId,
      tenantId: destination.tenantId,
      eventId: job.eventId,
      endpointId: job.endpointId,
      destinationId: job.destinationId,
      subscriptionId: job.subscriptionId,
      attemptNumber: job.attemptNumber,
      status: 'in_flight',
      scheduledFor: nowUtc6(),
      requestUrl: destination.url,
      requestHeaders,
      requestBody: body.subarray(0, config.payload.snippetBytes),
      responseStatusCode: null,
      responseHeaders: null,
      responseBody: null,
      latencyMs: null,
      errorClass: null,
      errorMessage: null,
      retryable: null,
      nextRetryAt: null,
      isReplay: job.isReplay,
      replayParentAttemptId: job.replayParentAttemptId,
      startedAt: nowUtc6(),
      completedAt: null,
      createdAt: job.attemptCreatedAt,
    };
  }

  private buildBaseHeaders(
    destination: Destination,
    payloadContentType?: string | null,
  ): Record<string, string> {
    const contentType = payloadContentType?.trim() || 'application/json';
    const headers: Record<string, string> = { 'content-type': contentType };
    if (destination.customHeaders && typeof destination.customHeaders === 'object') {
      for (const [k, v] of Object.entries(destination.customHeaders as Record<string, unknown>)) {
        headers[k.toLowerCase()] = String(v);
      }
    }
    return headers;
  }

  private applySignature(destination: Destination, body: Buffer, headers: Record<string, string>): void {
    if (destination.signingAlgorithm === 'none') return;
    if (!destination.signingSecretEnc || !destination.signatureHeader) {
      throw new Error('Destination signing is enabled but secret or signature header is missing');
    }
    const secret = this.cipher.decrypt(destination.signingSecretEnc);
    const sig = this.signing.sign(destination.signingAlgorithm, secret, body);
    headers[destination.signatureHeader.toLowerCase()] = sig.toString('hex');
  }

  private buildContext(event: WebhookEvent, payload: unknown): Record<string, unknown> {
    return {
      type: event.type,
      headers: event.headers ?? {},
      metadata: event.metadata ?? {},
      payloadSizeBytes: event.payloadSizeBytes,
      payload,
    };
  }

  private classifyTransportError(err: unknown): ErrorClass {
    if (err instanceof Error) {
      if (err.name === 'AbortError') return 'timeout';
      const msg = err.message.toLowerCase();
      if (msg.includes('certificate') || msg.includes('tls') || msg.includes('ssl')) return 'tls';
      if (msg.includes('getaddrinfo') || msg.includes('enotfound')) return 'dns';
      return 'network';
    }
    return 'internal';
  }
}
