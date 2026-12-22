import type { RowDataPacket } from 'mysql2/promise';
import type { Uuid } from '../../../lib/uuid';
import { uuidToBuffer, bufferToUuid } from '../../../lib/uuid';
import type { EventStatus, WebhookEvent } from '../../../domain/entities';
import type { WebhookEventRepository } from '../../../domain/ports/repositories';
import type { DbPool } from '../connection';

type WebhookEventRow = RowDataPacket & {
  id: Buffer;
  tenant_id: number;
  endpoint_id: number;
  direction: WebhookEvent['direction'];
  type: string | null;
  idempotency_key: string | null;
  headers: unknown | null;
  metadata: unknown | null;
  payload: Buffer | null;
  storage_driver: WebhookEvent['storageDriver'];
  object_key: string | null;
  payload_size_bytes: number;
  payload_hash: Buffer | null;
  payload_content_type: string | null;
  signature_status: WebhookEvent['signatureStatus'];
  verification_error: string | null;
  status: EventStatus;
  created_at: string;
};

function map(row: WebhookEventRow): WebhookEvent {
  return {
    id: bufferToUuid(row.id),
    tenantId: row.tenant_id,
    endpointId: row.endpoint_id,
    direction: row.direction,
    type: row.type,
    idempotencyKey: row.idempotency_key,
    headers: row.headers,
    metadata: row.metadata,
    payload: row.payload,
    storageDriver: row.storage_driver,
    objectKey: row.object_key,
    payloadSizeBytes: row.payload_size_bytes,
    payloadHash: row.payload_hash,
    payloadContentType: row.payload_content_type,
    signatureStatus: row.signature_status,
    verificationError: row.verification_error,
    status: row.status,
    createdAt: row.created_at,
  };
}

export class MySqlWebhookEventRepository implements WebhookEventRepository {
  constructor(private readonly pool: DbPool) {}

  async create(event: WebhookEvent): Promise<void> {
    await this.pool.execute(
      `INSERT INTO webhook_events
         (id, tenant_id, endpoint_id, direction, type, idempotency_key, headers, metadata,
          payload, storage_driver, object_key, payload_size_bytes, payload_hash, payload_content_type,
          signature_status, verification_error, status, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        uuidToBuffer(event.id),
        event.tenantId,
        event.endpointId,
        event.direction,
        event.type,
        event.idempotencyKey,
        event.headers ? JSON.stringify(event.headers) : null,
        event.metadata ? JSON.stringify(event.metadata) : null,
        event.payload,
        event.storageDriver,
        event.objectKey,
        event.payloadSizeBytes,
        event.payloadHash,
        event.payloadContentType,
        event.signatureStatus,
        event.verificationError,
        event.status,
        event.createdAt,
      ],
    );
  }

  async findById(id: Uuid, createdAt?: string): Promise<WebhookEvent | null> {
    const [rows] = createdAt
      ? await this.pool.execute<WebhookEventRow[]>(
          'SELECT * FROM webhook_events WHERE id = ? AND created_at = ?',
          [uuidToBuffer(id), createdAt],
        )
      : await this.pool.execute<WebhookEventRow[]>(
          'SELECT * FROM webhook_events WHERE id = ? LIMIT 1',
          [uuidToBuffer(id)],
        );
    return rows[0] ? map(rows[0]) : null;
  }

  async findByEndpointIdempotencyKey(
    endpointId: number,
    idempotencyKey: string,
    sinceUtc6: string,
  ): Promise<WebhookEvent | null> {
    const [rows] = await this.pool.execute<WebhookEventRow[]>(
      `SELECT * FROM webhook_events
        WHERE endpoint_id = ? AND idempotency_key = ? AND created_at >= ?
        ORDER BY created_at DESC LIMIT 1`,
      [endpointId, idempotencyKey, sinceUtc6],
    );
    return rows[0] ? map(rows[0]) : null;
  }

  async listByTenant(
    tenantId: number,
    opts?: { endpointId?: number; status?: EventStatus; limit?: number; offset?: number },
  ): Promise<WebhookEvent[]> {
    const where = ['tenant_id = ?'];
    const params: Array<string | number | Buffer | null> = [tenantId];
    if (opts?.endpointId !== undefined) {
      where.push('endpoint_id = ?');
      params.push(opts.endpointId);
    }
    if (opts?.status !== undefined) {
      where.push('status = ?');
      params.push(opts.status);
    }
    const limit = Math.max(1, Math.min(100, Math.trunc(opts?.limit ?? 50)));
    const offset = Math.max(0, Math.trunc(opts?.offset ?? 0));
    const [rows] = await this.pool.execute<WebhookEventRow[]>(
      `SELECT * FROM webhook_events WHERE ${where.join(' AND ')} ORDER BY created_at DESC LIMIT ${limit} OFFSET ${offset}`,
      params,
    );
    return rows.map(map);
  }

  async updateStatus(id: Uuid, createdAt: string, status: EventStatus): Promise<void> {
    await this.pool.execute('UPDATE webhook_events SET status = ? WHERE id = ? AND created_at = ?', [
      status,
      uuidToBuffer(id),
      createdAt,
    ]);
  }

  async countByTenantInRange(tenantId: number, startUtc6: string, endUtc6: string): Promise<number> {
    const [rows] = await this.pool.execute<Array<RowDataPacket & { cnt: number }>>(
      'SELECT COUNT(*) AS cnt FROM webhook_events WHERE tenant_id = ? AND created_at >= ? AND created_at < ?',
      [tenantId, startUtc6, endUtc6],
    );
    return Number(rows[0]?.cnt ?? 0);
  }
}
