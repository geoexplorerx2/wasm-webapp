import type { RowDataPacket } from 'mysql2/promise';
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

  async countActiveByTenant(tenantId: number): Promise<number> {
    const [rows] = await this.pool.execute<Array<RowDataPacket & { cnt: number }>>(
      "SELECT COUNT(*) AS cnt FROM endpoints WHERE tenant_id = ? AND status != 'deleted'",
      [tenantId],
    );
    return Number(rows[0]?.cnt ?? 0);
  }
}
