import type { RowDataPacket } from 'mysql2/promise';
import type { Destination } from '../../../domain/entities';
import type { DestinationRepository } from '../../../domain/ports/repositories';
import type { DbPool } from '../connection';
import { mapRateLimit, mapRetryPolicy } from '../json-mappers';
import type { RateLimit, RetryPolicy } from '../../../domain/value-objects';

type DestinationRow = RowDataPacket & {
  id: number;
  tenant_id: number;
  name: string;
  url: string;
  method: string;
  custom_headers: unknown | null;
  signing_algorithm: string;
  signing_secret_enc: Buffer | null;
  signing_secret_kid: string | null;
  signature_header: string | null;
  filter_rule_id: number | null;
  validation_rule_id: number | null;
  retry_policy: RetryPolicy;
  timeout_ms: number;
  rate_limit: RateLimit | null;
  max_payload_bytes: number;
  status: Destination['status'];
  metadata: unknown | null;
  created_at: string;
  updated_at: string;
};

function map(row: DestinationRow): Destination {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    name: row.name,
    url: row.url,
    method: row.method,
    customHeaders: row.custom_headers,
    signingAlgorithm: row.signing_algorithm,
    signingSecretEnc: row.signing_secret_enc,
    signingSecretKid: row.signing_secret_kid,
    signatureHeader: row.signature_header,
    filterRuleId: row.filter_rule_id,
    validationRuleId: row.validation_rule_id,
    retryPolicy: mapRetryPolicy(row.retry_policy),
    timeoutMs: row.timeout_ms,
    rateLimit: mapRateLimit(row.rate_limit),
    maxPayloadBytes: row.max_payload_bytes,
    status: row.status,
    metadata: row.metadata,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class MySqlDestinationRepository implements DestinationRepository {
  constructor(private readonly pool: DbPool) {}

  async findById(id: number): Promise<Destination | null> {
    const [rows] = await this.pool.execute<DestinationRow[]>(
      'SELECT * FROM destinations WHERE id = ?',
      [id],
    );
    return rows[0] ? map(rows[0]) : null;
  }

  async countActiveByTenant(tenantId: number): Promise<number> {
    const [rows] = await this.pool.execute<Array<RowDataPacket & { cnt: number }>>(
      "SELECT COUNT(*) AS cnt FROM destinations WHERE tenant_id = ? AND status != 'deleted'",
      [tenantId],
    );
    return Number(rows[0]?.cnt ?? 0);
  }
}
