import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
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
  transform_rule_id?: number | null;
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
    transformRuleId: row.transform_rule_id ?? null,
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

  async listByTenant(tenantId: number): Promise<Destination[]> {
    const [rows] = await this.pool.execute<DestinationRow[]>(
      "SELECT * FROM destinations WHERE tenant_id = ? AND status != 'deleted' ORDER BY id DESC",
      [tenantId],
    );
    return rows.map(map);
  }

  async create(data: Omit<Destination, 'id' | 'createdAt' | 'updatedAt'>): Promise<Destination> {
    const [res] = await this.pool.execute<ResultSetHeader>(
      `INSERT INTO destinations
         (tenant_id, name, url, method, custom_headers, signing_algorithm, signing_secret_enc, signing_secret_kid,
          signature_header, filter_rule_id, validation_rule_id, transform_rule_id, retry_policy, timeout_ms,
          rate_limit, max_payload_bytes, status, metadata)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        data.tenantId,
        data.name,
        data.url,
        data.method,
        data.customHeaders ? JSON.stringify(data.customHeaders) : null,
        data.signingAlgorithm,
        data.signingSecretEnc,
        data.signingSecretKid,
        data.signatureHeader,
        data.filterRuleId,
        data.validationRuleId,
        data.transformRuleId,
        JSON.stringify(data.retryPolicy),
        data.timeoutMs,
        data.rateLimit ? JSON.stringify(data.rateLimit) : null,
        data.maxPayloadBytes,
        data.status,
        data.metadata ? JSON.stringify(data.metadata) : null,
      ],
    );
    const created = await this.findById(res.insertId);
    if (!created) throw new Error('Failed to load created destination');
    return created;
  }

  async update(
    id: number,
    tenantId: number,
    patch: Partial<Omit<Destination, 'id' | 'tenantId' | 'createdAt' | 'updatedAt'>>,
  ): Promise<Destination | null> {
    const mapCols: Record<string, [string, (v: unknown) => string | number | Buffer | null]> = {
      name: ['name', (v) => String(v)],
      url: ['url', (v) => String(v)],
      method: ['method', (v) => String(v)],
      customHeaders: ['custom_headers', (v) => (v ? JSON.stringify(v) : null)],
      signingAlgorithm: ['signing_algorithm', (v) => String(v)],
      signingSecretEnc: ['signing_secret_enc', (v) => (Buffer.isBuffer(v) ? v : null)],
      signingSecretKid: ['signing_secret_kid', (v) => (v === null ? null : String(v))],
      signatureHeader: ['signature_header', (v) => (v === null ? null : String(v))],
      filterRuleId: ['filter_rule_id', (v) => (v === null ? null : Number(v))],
      validationRuleId: ['validation_rule_id', (v) => (v === null ? null : Number(v))],
      transformRuleId: ['transform_rule_id', (v) => (v === null ? null : Number(v))],
      retryPolicy: ['retry_policy', (v) => JSON.stringify(v)],
      timeoutMs: ['timeout_ms', (v) => Number(v)],
      rateLimit: ['rate_limit', (v) => (v ? JSON.stringify(v) : null)],
      maxPayloadBytes: ['max_payload_bytes', (v) => Number(v)],
      status: ['status', (v) => String(v)],
      metadata: ['metadata', (v) => (v ? JSON.stringify(v) : null)],
    };
    const sets: string[] = [];
    const values: Array<string | number | Buffer | null> = [];
    for (const [k, v] of Object.entries(patch)) {
      if (v === undefined || !mapCols[k]) continue;
      const [col, ser] = mapCols[k];
      sets.push(`${col} = ?`);
      values.push(ser(v));
    }
    if (sets.length === 0) {
      const existing = await this.findById(id);
      return existing && existing.tenantId === tenantId && existing.status !== 'deleted' ? existing : null;
    }
    values.push(id, tenantId);
    const [res] = await this.pool.execute<ResultSetHeader>(
      `UPDATE destinations SET ${sets.join(', ')} WHERE id = ? AND tenant_id = ? AND status != 'deleted'`,
      values,
    );
    if (res.affectedRows === 0) return null;
    return this.findById(id);
  }

  async softDelete(id: number, tenantId: number): Promise<boolean> {
    const [res] = await this.pool.execute<ResultSetHeader>(
      "UPDATE destinations SET status = 'deleted' WHERE id = ? AND tenant_id = ? AND status != 'deleted'",
      [id, tenantId],
    );
    return res.affectedRows > 0;
  }

  async countActiveByTenant(tenantId: number): Promise<number> {
    const [rows] = await this.pool.execute<Array<RowDataPacket & { cnt: number }>>(
      "SELECT COUNT(*) AS cnt FROM destinations WHERE tenant_id = ? AND status != 'deleted'",
      [tenantId],
    );
    return Number(rows[0]?.cnt ?? 0);
  }
}
