import { randomBytes } from 'node:crypto';
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { getApp } from '../../../../src/bootstrap';
import { DEFAULT_RETRY_POLICY } from '../../../../src/domain/value-objects';
import { ulid } from '../../../../src/lib/uuid';
import { handleApiError } from '../../../../src/presentation/api-helpers';

const DEMO_SLUG = 'demo-tenant';
const DEMO_KEY_NAME = 'dev-seed-key';

async function seedDemoTenant(request: Request): Promise<Response> {
  if (process.env.NODE_ENV === 'production') {
    return Response.json({ error: 'NOT_FOUND', message: 'Not found' }, { status: 404 });
  }

  try {
    const app = await getApp();

    // 1. Ensure a default plan exists.
    let plan = await app.repos.plans.findByCode('starter');
    if (!plan) {
      await app.pool.execute(
        `INSERT INTO plans (code, name, description, quota_limits, price, is_active)
         VALUES ('starter', 'Starter', 'Entry tier for small integrations', ?, ?, 1)
         ON DUPLICATE KEY UPDATE is_active = 1`,
        [
          JSON.stringify({
            max_endpoints: 5,
            max_destinations: 5,
            max_events_per_month: 10000,
            max_payload_bytes: 262144,
            retention_days: 90,
            rate_limit_rps: 10,
          }),
          JSON.stringify({ currency: 'USD', amount_cents: 0, billing_period: 'month' }),
        ],
      );
      plan = await app.repos.plans.findByCode('starter');
    }
    if (!plan) throw new Error('Failed to ensure starter plan');

    // 2. Create or reuse demo tenant (en_US, UTC, US).
    const [tenantRows] = await app.pool.execute<Array<RowDataPacket & { id: number }>>(
      'SELECT id FROM tenants WHERE slug = ? LIMIT 1',
      [DEMO_SLUG],
    );
    let tenantId = tenantRows[0]?.id;
    if (!tenantId) {
      const [ins] = await app.pool.execute<ResultSetHeader>(
        `INSERT INTO tenants (ulid, name, slug, plan_id, status, locale, timezone, metadata)
         VALUES (?, 'Demo Tenant', ?, ?, 'active', 'en_US', 'UTC', ?)`,
        [ulid(), DEMO_SLUG, plan.id, JSON.stringify({ region: 'US' })],
      );
      tenantId = ins.insertId;
    } else {
      await app.pool.execute(
        `UPDATE tenants SET status = 'active', plan_id = COALESCE(plan_id, ?) WHERE id = ?`,
        [plan.id, tenantId],
      );
    }

    // 3. Issue a fresh Bearer API key matching ApiKeyAuthService rules.
    await app.pool.execute('DELETE FROM api_keys WHERE tenant_id = ? AND name = ?', [
      tenantId,
      DEMO_KEY_NAME,
    ]);
    const apiKey = `sp_dev_${randomBytes(24).toString('hex')}`;
    const keyPrefix = apiKey.slice(0, 12);
    const keyHash = app.compute.sha256(Buffer.from(apiKey, 'utf8'));
    await app.pool.execute(
      `INSERT INTO api_keys (tenant_id, name, key_prefix, key_hash, scopes, status)
       VALUES (?, ?, ?, ?, ?, 'active')`,
      [tenantId, DEMO_KEY_NAME, keyPrefix, keyHash, JSON.stringify(['*'])],
    );

    // 4. Ensure sample Endpoint, Destination (local dev echo), Rule, and Subscription.
    const existingEndpoints = await app.repos.endpoints.listByTenant(tenantId);
    const endpoint =
      existingEndpoints.find((e) => e.name === 'Demo Ingest Endpoint') ??
      (await app.repos.endpoints.create({
        tenantId,
        name: 'Demo Ingest Endpoint',
        endpointKey: ulid(),
        status: 'active',
        signingAlgorithm: 'none',
        signingSecretEnc: null,
        signingSecretKid: null,
        signatureHeader: null,
        verificationConfig: null,
        idempotencyHeader: 'idempotency-key',
        maxPayloadBytes: 262_144,
        ingestTimeoutMs: 5000,
        metadata: null,
      }));

    const reqUrl = new URL(request.url);
    const port = reqUrl.port || '3000';
    const destinationUrl = `http://127.0.0.1:${port}/api/dev/echo`;
    const ingestUrl = `http://127.0.0.1:${port}/api/webhooks/${endpoint.endpointKey}`;

    const existingRules = await app.repos.rules.listByTenant(tenantId, 'filter');
    const rule =
      existingRules.find((r) => r.name === 'Demo Order Filter') ??
      (await app.repos.rules.create({
        tenantId,
        name: 'Demo Order Filter',
        kind: 'filter',
        expression: { op: 'exists', field: 'type' },
        schemaVersion: 1,
        compiledArtifactKey: null,
      }));

    const existingDestinations = await app.repos.destinations.listByTenant(tenantId);
    const destination =
      existingDestinations.find((d) => d.name === 'Dev Echo Sink') ??
      (await app.repos.destinations.create({
        tenantId,
        name: 'Dev Echo Sink',
        url: destinationUrl,
        method: 'POST',
        customHeaders: null,
        signingAlgorithm: 'none',
        signingSecretEnc: null,
        signingSecretKid: null,
        signatureHeader: null,
        filterRuleId: null,
        validationRuleId: null,
        transformRuleId: null,
        retryPolicy: DEFAULT_RETRY_POLICY,
        timeoutMs: 5000,
        rateLimit: null,
        maxPayloadBytes: 262_144,
        status: 'active',
        metadata: null,
      }));

    const existingSub = await app.repos.subscriptions.findByEndpointAndDestination(endpoint.id, destination.id);
    const subscription =
      existingSub ??
      (await app.repos.subscriptions.create({
        tenantId,
        endpointId: endpoint.id,
        destinationId: destination.id,
        enabled: true,
        filterRuleId: rule.id,
        validationRuleId: null,
        transformRuleId: null,
        retryPolicy: null,
        rateLimit: null,
      }));

    const sampleCurl = `curl -X POST "${ingestUrl}" -H "Content-Type: application/json" -H "x-event-type: order.paid" -H "idempotency-key: demo-1" -d '{"orderId":101,"amount":4900}'`;

    return Response.json(
      {
        apiKey,
        tenantId,
        endpointKey: endpoint.endpointKey,
        ingestUrl,
        destinationUrl,
        ruleId: rule.id,
        subscriptionId: subscription.id,
        sampleCurl,
      },
      { status: 200 },
    );
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request): Promise<Response> {
  return seedDemoTenant(request);
}

export async function GET(request: Request): Promise<Response> {
  return seedDemoTenant(request);
}
