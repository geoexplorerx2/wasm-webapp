import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import type { User } from '../../../domain/entities';
import type { UserRepository } from '../../../domain/ports/repositories';
import type { DbPool } from '../connection';

type UserRow = RowDataPacket & {
  id: number;
  tenant_id: number;
  email: string;
  password_hash: string;
  full_name: string;
  role: User['role'];
  status: User['status'];
  created_at: string;
  updated_at: string;
};

function map(row: UserRow): User {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    email: row.email,
    passwordHash: row.password_hash,
    fullName: row.full_name,
    role: row.role,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class MySqlUserRepository implements UserRepository {
  constructor(private readonly pool: DbPool) {}

  async findById(id: number): Promise<User | null> {
    const [rows] = await this.pool.execute<UserRow[]>('SELECT * FROM users WHERE id = ?', [id]);
    return rows[0] ? map(rows[0]) : null;
  }

  async findByEmail(email: string): Promise<User | null> {
    const [rows] = await this.pool.execute<UserRow[]>('SELECT * FROM users WHERE email = ? LIMIT 1', [
      email.toLowerCase(),
    ]);
    return rows[0] ? map(rows[0]) : null;
  }

  async create(data: Omit<User, 'id' | 'createdAt' | 'updatedAt'>): Promise<User> {
    const [res] = await this.pool.execute<ResultSetHeader>(
      `INSERT INTO users (tenant_id, email, password_hash, full_name, role, status)
       VALUES (?,?,?,?,?,?)`,
      [data.tenantId, data.email.toLowerCase(), data.passwordHash, data.fullName, data.role, data.status],
    );
    const created = await this.findById(res.insertId);
    if (!created) throw new Error('Failed to load created user');
    return created;
  }
}
