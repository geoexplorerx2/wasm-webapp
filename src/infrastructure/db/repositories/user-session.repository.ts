import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import type { UserSession } from '../../../domain/entities';
import type { UserSessionRepository } from '../../../domain/ports/repositories';
import type { DbPool } from '../connection';

type SessionRow = RowDataPacket & {
  id: number;
  user_id: number;
  token_hash: Buffer;
  expires_at: string;
  created_at: string;
};

function map(row: SessionRow): UserSession {
  return {
    id: row.id,
    userId: row.user_id,
    tokenHash: row.token_hash,
    expiresAt: row.expires_at,
    createdAt: row.created_at,
  };
}

export class MySqlUserSessionRepository implements UserSessionRepository {
  constructor(private readonly pool: DbPool) {}

  async create(data: Omit<UserSession, 'id' | 'createdAt'>): Promise<UserSession> {
    const [res] = await this.pool.execute<ResultSetHeader>(
      `INSERT INTO user_sessions (user_id, token_hash, expires_at)
       VALUES (?,?,?)`,
      [data.userId, data.tokenHash, data.expiresAt],
    );
    const [rows] = await this.pool.execute<SessionRow[]>('SELECT * FROM user_sessions WHERE id = ?', [
      res.insertId,
    ]);
    if (!rows[0]) throw new Error('Failed to load created session');
    return map(rows[0]);
  }

  async findByTokenHash(tokenHash: Buffer): Promise<UserSession | null> {
    const [rows] = await this.pool.execute<SessionRow[]>(
      'SELECT * FROM user_sessions WHERE token_hash = ? LIMIT 1',
      [tokenHash],
    );
    return rows[0] ? map(rows[0]) : null;
  }

  async deleteByTokenHash(tokenHash: Buffer): Promise<void> {
    await this.pool.execute('DELETE FROM user_sessions WHERE token_hash = ?', [tokenHash]);
  }
}
