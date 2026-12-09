import type { RowDataPacket } from 'mysql2/promise';
import type { Uuid } from '../../../lib/uuid';
import { uuidToBuffer, bufferToUuid } from '../../../lib/uuid';
import type { AttemptStatus, DeliveryAttempt } from '../../../domain/entities';
import type { DeliveryAttemptRepository } from '../../../domain/ports/repositories';
import type { DbPool } from '../connection';

type DeliveryAttemptRow = RowDataPacket & {
  id: Buffer;
  tenant_id: number;
  event_id: Buffer;
  endpoint_id: number | null;
  destination_id: number;
  subscription_id: number | null;
  attempt_number: number;
  status: DeliveryAttempt['status'];
  scheduled_for: string;
  request_url: string;
  request_headers: unknown | null;
  request_body: Buffer | null;
  response_status_code: number | null;
  response_headers: unknown | null;
  response_body: Buffer | null;
  latency_ms: number | null;
  error_class: DeliveryAttempt['errorClass'];
  error_message: string | null;
  retryable: number | null;
  next_retry_at: string | null;
  is_replay: number;
  replay_parent_attempt_id: Buffer | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
};

function map(row: DeliveryAttemptRow): DeliveryAttempt {
  return {
    id: bufferToUuid(row.id),
    tenantId: row.tenant_id,
    eventId: bufferToUuid(row.event_id),
    endpointId: row.endpoint_id,
    destinationId: row.destination_id,
    subscriptionId: row.subscription_id,
    attemptNumber: row.attempt_number,
    status: row.status,
    scheduledFor: row.scheduled_for,
    requestUrl: row.request_url,
    requestHeaders: row.request_headers,
    requestBody: row.request_body,
    responseStatusCode: row.response_status_code,
    responseHeaders: row.response_headers,
    responseBody: row.response_body,
    latencyMs: row.latency_ms,
    errorClass: row.error_class,
    errorMessage: row.error_message,
    retryable: row.retryable === null ? null : row.retryable === 1,
    nextRetryAt: row.next_retry_at,
    isReplay: row.is_replay === 1,
    replayParentAttemptId: row.replay_parent_attempt_id ? bufferToUuid(row.replay_parent_attempt_id) : null,
    startedAt: row.started_at,
    completedAt: row.completed_at,
    createdAt: row.created_at,
  };
}

/** camelCase -> snake_case column mapping for mutable outcome fields. */
const COLUMNS: Record<string, string> = {
  status: 'status',
  responseStatusCode: 'response_status_code',
  responseHeaders: 'response_headers',
  responseBody: 'response_body',
  latencyMs: 'latency_ms',
  errorClass: 'error_class',
  errorMessage: 'error_message',
  retryable: 'retryable',
  nextRetryAt: 'next_retry_at',
  startedAt: 'started_at',
  completedAt: 'completed_at',
  requestHeaders: 'request_headers',
  requestBody: 'request_body',
};

function serialize(column: string, value: unknown): string | number | Buffer | null {
  if (value === null || value === undefined) return null;
  if (column === 'response_headers' || column === 'request_headers') return JSON.stringify(value);
  if (column === 'retryable') return value ? 1 : 0;
  if (Buffer.isBuffer(value)) return value;
  if (typeof value === 'number' || typeof value === 'string') return value;
  return String(value);
}

export class MySqlDeliveryAttemptRepository implements DeliveryAttemptRepository {
  constructor(private readonly pool: DbPool) {}

  async create(attempt: DeliveryAttempt): Promise<void> {
    await this.pool.execute(
      `INSERT INTO delivery_attempts
         (id, tenant_id, event_id, endpoint_id, destination_id, subscription_id, attempt_number,
          status, scheduled_for, request_url, request_headers, request_body,
          response_status_code, response_headers, response_body, latency_ms, error_class,
          error_message, retryable, next_retry_at, is_replay, replay_parent_attempt_id,
          started_at, completed_at, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        uuidToBuffer(attempt.id),
        attempt.tenantId,
        uuidToBuffer(attempt.eventId),
        attempt.endpointId,
        attempt.destinationId,
        attempt.subscriptionId,
        attempt.attemptNumber,
        attempt.status,
        attempt.scheduledFor,
        attempt.requestUrl,
        attempt.requestHeaders ? JSON.stringify(attempt.requestHeaders) : null,
        attempt.requestBody,
        attempt.responseStatusCode,
        attempt.responseHeaders ? JSON.stringify(attempt.responseHeaders) : null,
        attempt.responseBody,
        attempt.latencyMs,
        attempt.errorClass,
        attempt.errorMessage,
        attempt.retryable === null ? null : attempt.retryable ? 1 : 0,
        attempt.nextRetryAt,
        attempt.isReplay ? 1 : 0,
        attempt.replayParentAttemptId ? uuidToBuffer(attempt.replayParentAttemptId) : null,
        attempt.startedAt,
        attempt.completedAt,
        attempt.createdAt,
      ],
    );
  }

  async updateOutcome(id: Uuid, createdAt: string, patch: Partial<DeliveryAttempt>): Promise<void> {
    const sets: string[] = [];
    const values: Array<string | number | Buffer | null> = [];

    for (const [key, value] of Object.entries(patch)) {
      if (value === undefined) continue;
      const column = COLUMNS[key];
      if (!column) continue;
      sets.push(`${column} = ?`);
      values.push(serialize(column, value));
    }

    if (sets.length === 0) return;
    values.push(uuidToBuffer(id), createdAt);
    await this.pool.execute(
      `UPDATE delivery_attempts SET ${sets.join(', ')} WHERE id = ? AND created_at = ?`,
      values,
    );
  }

  async findById(id: Uuid, createdAt?: string): Promise<DeliveryAttempt | null> {
    const [rows] = createdAt
      ? await this.pool.execute<DeliveryAttemptRow[]>(
          'SELECT * FROM delivery_attempts WHERE id = ? AND created_at = ?',
          [uuidToBuffer(id), createdAt],
        )
      : await this.pool.execute<DeliveryAttemptRow[]>(
          'SELECT * FROM delivery_attempts WHERE id = ? LIMIT 1',
          [uuidToBuffer(id)],
        );
    return rows[0] ? map(rows[0]) : null;
  }

  async listByEvent(eventId: Uuid, createdAt: string): Promise<DeliveryAttempt[]> {
    const [rows] = await this.pool.execute<DeliveryAttemptRow[]>(
      'SELECT * FROM delivery_attempts WHERE event_id = ? AND created_at >= ? ORDER BY attempt_number',
      [uuidToBuffer(eventId), createdAt],
    );
    return rows.map(map);
  }

  async listByTenant(
    tenantId: number,
    opts?: { eventId?: Uuid; destinationId?: number; status?: AttemptStatus; limit?: number; offset?: number },
  ): Promise<DeliveryAttempt[]> {
    const where = ['tenant_id = ?'];
    const params: Array<string | number | Buffer | null> = [tenantId];
    if (opts?.eventId !== undefined) {
      where.push('event_id = ?');
      params.push(uuidToBuffer(opts.eventId));
    }
    if (opts?.destinationId !== undefined) {
      where.push('destination_id = ?');
      params.push(opts.destinationId);
    }
    if (opts?.status !== undefined) {
      where.push('status = ?');
      params.push(opts.status);
    }
    const limit = Math.max(1, Math.min(100, Math.trunc(opts?.limit ?? 50)));
    const offset = Math.max(0, Math.trunc(opts?.offset ?? 0));
    const [rows] = await this.pool.execute<DeliveryAttemptRow[]>(
      `SELECT * FROM delivery_attempts WHERE ${where.join(' AND ')} ORDER BY created_at DESC LIMIT ${limit} OFFSET ${offset}`,
      params,
    );
    return rows.map(map);
  }
}
