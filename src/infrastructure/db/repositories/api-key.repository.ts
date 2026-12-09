import type { RowDataPacket } from 'mysql2/promise';
import type { ApiKey } from '../../../domain/entities';
import type { ApiKeyRepository } from '../../../domain/ports/repositories';
import type { DbPool } from '../connection';

type ApiKeyRow = RowDataPacket & {
  id: number;
  tenant_id: number;
  name: string;
  key_prefix: string;
  key_hash: Buffer;
  scopes: string[];
  status: ApiKey['status'];
  expires_at: string | null;
  last_used_at: string | null;
  revoked_at: string | null;
  created_at: string;
  updated_at: string;
};

function map(row: ApiKeyRow): ApiKey {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    name: row.name,
    keyPrefix: row.key_prefix,
    keyHash: row.key_hash,
    scopes: row.scopes,
    status: row.status,
    expiresAt: row.expires_at,
    lastUsedAt: row.last_used_at,
    revokedAt: row.revoked_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class MySqlApiKeyRepository implements ApiKeyRepository {
  constructor(private readonly pool: DbPool) {}

  async findByPrefix(prefix: string): Promise<ApiKey | null> {
    const [rows] = await this.pool.execute<ApiKeyRow[]>(
      'SELECT * FROM api_keys WHERE key_prefix = ? LIMIT 5',
      [prefix],
    );
    return rows[0] ? map(rows[0]) : null;
  }

  async touchLastUsed(id: number): Promise<void> {
    await this.pool.execute('UPDATE api_keys SET last_used_at = NOW(6) WHERE id = ?', [id]);
  }
}
