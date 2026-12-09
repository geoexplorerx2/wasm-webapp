import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import type { Endpoint } from '../../../domain/entities';
import type { EndpointRepository } from '../../../domain/ports/repositories';
import type { DbPool } from '../connection';

type EndpointRow = RowDataPacket & {
  id: number;
  tenant_id: number;
  name: string;
  endpoint_key: string;
  status: Endpoint['status'];
  signing_algorithm: string;
  signing_secret_enc: Buffer | null;
  signing_secret_kid: string | null;
  signature_header: string | null;
  verification_config: unknown | null;
  idempotency_header: string | null;
  max_payload_bytes: number;
  ingest_timeout_ms: number;
  metadata: unknown | null;
  created_at: string;
  updated_at: string;
};

function map(row: EndpointRow): Endpoint {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    name: row.name,
    endpointKey: row.endpoint_key,
    status: row.status,
    signingAlgorithm: row.signing_algorithm,
    signingSecretEnc: row.signing_secret_enc,
    signingSecretKid: row.signing_secret_kid,
    signatureHeader: row.signature_header,
    verificationConfig: row.verification_config,
    idempotencyHeader: row.idempotency_header,
    maxPayloadBytes: row.max_payload_bytes,
    ingestTimeoutMs: row.ingest_timeout_ms,
    metadata: row.metadata,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class MySqlEndpointRepository implements EndpointRepository {
  constructor(private readonly pool: DbPool) {}

  async findById(id: number): Promise<Endpoint | null> {
    const [rows] = await this.pool.execute<EndpointRow[]>('SELECT * FROM endpoints WHERE id = ?', [id]);
    return rows[0] ? map(rows[0]) : null;
  }

  async findByKey(endpointKey: string): Promise<Endpoint | null> {
    const [rows] = await this.pool.execute<EndpointRow[]>(
      'SELECT * FROM endpoints WHERE endpoint_key = ?',
      [endpointKey],
    );
    return rows[0] ? map(rows[0]) : null;
  }

  async listByTenant(tenantId: number): Promise<Endpoint[]> {
    const [rows] = await this.pool.execute<EndpointRow[]>(
      "SELECT * FROM endpoints WHERE tenant_id = ? AND status != 'deleted' ORDER BY id DESC",
      [tenantId],
    );
    return rows.map(map);
  }

  async create(data: Omit<Endpoint, 'id' | 'createdAt' | 'updatedAt'>): Promise<Endpoint> {
    const [res] = await this.pool.execute<ResultSetHeader>(
      `INSERT INTO endpoints
         (tenant_id, name, endpoint_key, status, signing_algorithm, signing_secret_enc, signing_secret_kid,
          signature_header, verification_config, idempotency_header, max_payload_bytes, ingest_timeout_ms, metadata)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        data.tenantId,
        data.name,
        data.endpointKey,
        data.status,
        data.signingAlgorithm,
        data.signingSecretEnc,
        data.signingSecretKid,
        data.signatureHeader,
        data.verificationConfig ? JSON.stringify(data.verificationConfig) : null,
        data.idempotencyHeader,
        data.maxPayloadBytes,
        data.ingestTimeoutMs,
        data.metadata ? JSON.stringify(data.metadata) : null,
      ],
    );
    const created = await this.findById(res.insertId);
    if (!created) throw new Error('Failed to load created endpoint');
    return created;
  }

  async update(
    id: number,
    tenantId: number,
    patch: Partial<Omit<Endpoint, 'id' | 'tenantId' | 'endpointKey' | 'createdAt' | 'updatedAt'>>,
  ): Promise<Endpoint | null> {
    const mapCols: Record<string, [string, (v: unknown) => string | number | Buffer | null]> = {
      name: ['name', (v) => String(v)],
      status: ['status', (v) => String(v)],
      signingAlgorithm: ['signing_algorithm', (v) => String(v)],
      signingSecretEnc: ['signing_secret_enc', (v) => (Buffer.isBuffer(v) ? v : null)],
      signingSecretKid: ['signing_secret_kid', (v) => (v === null ? null : String(v))],
      signatureHeader: ['signature_header', (v) => (v === null ? null : String(v))],
      verificationConfig: ['verification_config', (v) => (v ? JSON.stringify(v) : null)],
      idempotencyHeader: ['idempotency_header', (v) => (v === null ? null : String(v))],
      maxPayloadBytes: ['max_payload_bytes', (v) => Number(v)],
      ingestTimeoutMs: ['ingest_timeout_ms', (v) => Number(v)],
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
      `UPDATE endpoints SET ${sets.join(', ')} WHERE id = ? AND tenant_id = ? AND status != 'deleted'`,
      values,
    );
    if (res.affectedRows === 0) return null;
    return this.findById(id);
  }

  async softDelete(id: number, tenantId: number): Promise<boolean> {
    const [res] = await this.pool.execute<ResultSetHeader>(
      "UPDATE endpoints SET status = 'deleted' WHERE id = ? AND tenant_id = ? AND status != 'deleted'",
      [id, tenantId],
    );
    return res.affectedRows > 0;
  }

  async countActiveByTenant(tenantId: number): Promise<number> {
    const [rows] = await this.pool.execute<Array<RowDataPacket & { cnt: number }>>(
      "SELECT COUNT(*) AS cnt FROM endpoints WHERE tenant_id = ? AND status != 'deleted'",
      [tenantId],
    );
    return Number(rows[0]?.cnt ?? 0);
  }
}
