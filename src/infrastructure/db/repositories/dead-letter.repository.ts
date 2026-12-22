import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import type { Uuid } from '../../../lib/uuid';
import { uuidToBuffer, bufferToUuid } from '../../../lib/uuid';
import type { DeadLetterEvent, DeadLetterStatus } from '../../../domain/entities';
import type { DeadLetterRepository } from '../../../domain/ports/repositories';
import type { DbPool } from '../connection';

type DeadLetterRow = RowDataPacket & {
  id: Buffer;
  tenant_id: number;
  event_id: Buffer;
  endpoint_id: number | null;
  destination_id: number;
  subscription_id: number | null;
  last_attempt_id: Buffer | null;
  attempts_count: number;
  error_class: DeadLetterEvent['errorClass'];
  error_message: string | null;
  status: DeadLetterEvent['status'];
  replayed_at: string | null;
  replay_attempt_id: Buffer | null;
  created_at: string;
};

function map(row: DeadLetterRow): DeadLetterEvent {
  return {
    id: bufferToUuid(row.id),
    tenantId: row.tenant_id,
    eventId: bufferToUuid(row.event_id),
    endpointId: row.endpoint_id,
    destinationId: row.destination_id,
    subscriptionId: row.subscription_id,
    lastAttemptId: row.last_attempt_id ? bufferToUuid(row.last_attempt_id) : null,
    attemptsCount: row.attempts_count,
    errorClass: row.error_class,
    errorMessage: row.error_message,
    status: row.status,
    replayedAt: row.replayed_at,
    replayAttemptId: row.replay_attempt_id ? bufferToUuid(row.replay_attempt_id) : null,
    createdAt: row.created_at,
  };
}

export class MySqlDeadLetterRepository implements DeadLetterRepository {
  constructor(private readonly pool: DbPool) {}

  async create(entry: DeadLetterEvent): Promise<void> {
    await this.pool.execute(
      `INSERT INTO dead_letter_events
         (id, tenant_id, event_id, endpoint_id, destination_id, subscription_id,
          last_attempt_id, attempts_count, error_class, error_message, status,
          replayed_at, replay_attempt_id, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        uuidToBuffer(entry.id),
        entry.tenantId,
        uuidToBuffer(entry.eventId),
        entry.endpointId,
        entry.destinationId,
        entry.subscriptionId,
        entry.lastAttemptId ? uuidToBuffer(entry.lastAttemptId) : null,
        entry.attemptsCount,
        entry.errorClass,
        entry.errorMessage,
        entry.status,
        entry.replayedAt,
        entry.replayAttemptId ? uuidToBuffer(entry.replayAttemptId) : null,
        entry.createdAt,
      ],
    );
  }

  async findById(id: Uuid, createdAt?: string): Promise<DeadLetterEvent | null> {
    const [rows] = createdAt
      ? await this.pool.execute<DeadLetterRow[]>(
          'SELECT * FROM dead_letter_events WHERE id = ? AND created_at = ?',
          [uuidToBuffer(id), createdAt],
        )
      : await this.pool.execute<DeadLetterRow[]>(
          'SELECT * FROM dead_letter_events WHERE id = ? LIMIT 1',
          [uuidToBuffer(id)],
        );
    return rows[0] ? map(rows[0]) : null;
  }

  async listByTenant(
    tenantId: number,
    opts?: { status?: DeadLetterStatus; destinationId?: number; limit?: number; offset?: number },
  ): Promise<DeadLetterEvent[]> {
    const where = ['tenant_id = ?'];
    const params: Array<string | number | Buffer | null> = [tenantId];
    if (opts?.status !== undefined) {
      where.push('status = ?');
      params.push(opts.status);
    }
    if (opts?.destinationId !== undefined) {
      where.push('destination_id = ?');
      params.push(opts.destinationId);
    }
    const limit = Math.max(1, Math.min(100, Math.trunc(opts?.limit ?? 50)));
    const offset = Math.max(0, Math.trunc(opts?.offset ?? 0));
    const [rows] = await this.pool.execute<DeadLetterRow[]>(
      `SELECT * FROM dead_letter_events WHERE ${where.join(' AND ')} ORDER BY created_at DESC LIMIT ${limit} OFFSET ${offset}`,
      params,
    );
    return rows.map(map);
  }

  async findPendingByEventAndDestination(eventId: Uuid, destinationId: number): Promise<DeadLetterEvent | null> {
    const [rows] = await this.pool.execute<DeadLetterRow[]>(
      `SELECT * FROM dead_letter_events
        WHERE event_id = ? AND destination_id = ? AND status = 'pending'
        ORDER BY created_at DESC LIMIT 1`,
      [uuidToBuffer(eventId), destinationId],
    );
    return rows[0] ? map(rows[0]) : null;
  }

  async markReplayed(id: Uuid, createdAt: string, replayedAt: string, replayAttemptId: Uuid): Promise<boolean> {
    const [res] = await this.pool.execute<ResultSetHeader>(
      `UPDATE dead_letter_events
          SET status = 'replayed', replayed_at = ?, replay_attempt_id = ?
        WHERE id = ? AND created_at = ? AND status = 'pending'`,
      [replayedAt, uuidToBuffer(replayAttemptId), uuidToBuffer(id), createdAt],
    );
    return res.affectedRows > 0;
  }

  async revertReplay(id: Uuid, createdAt: string, replayAttemptId: Uuid): Promise<boolean> {
    const [res] = await this.pool.execute<ResultSetHeader>(
      `UPDATE dead_letter_events
          SET status = 'pending', replayed_at = NULL, replay_attempt_id = NULL
        WHERE id = ? AND created_at = ? AND status = 'replayed' AND replay_attempt_id = ?`,
      [uuidToBuffer(id), createdAt, uuidToBuffer(replayAttemptId)],
    );
    return res.affectedRows > 0;
  }

  async markDiscarded(id: Uuid, createdAt: string): Promise<boolean> {
    const [res] = await this.pool.execute<ResultSetHeader>(
      `UPDATE dead_letter_events
          SET status = 'discarded'
        WHERE id = ? AND created_at = ? AND status = 'pending'`,
      [uuidToBuffer(id), createdAt],
    );
    return res.affectedRows > 0;
  }
}
