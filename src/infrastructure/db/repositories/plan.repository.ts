import type { RowDataPacket } from 'mysql2/promise';
import type { Plan } from '../../../domain/entities';
import type { PlanRepository } from '../../../domain/ports/repositories';
import type { DbPool } from '../connection';
import { mapPrice, mapQuotaLimits } from '../json-mappers';
import type { Price, QuotaLimits } from '../../../domain/value-objects';

type PlanRow = RowDataPacket & {
  id: number;
  code: string;
  name: string;
  description: string | null;
  quota_limits: QuotaLimits;
  price: Price | null;
  is_active: number;
  created_at: string;
  updated_at: string;
};

function map(row: PlanRow): Plan {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description,
    quotaLimits: mapQuotaLimits(row.quota_limits),
    price: mapPrice(row.price),
    isActive: row.is_active === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class MySqlPlanRepository implements PlanRepository {
  constructor(private readonly pool: DbPool) {}

  async findById(id: number): Promise<Plan | null> {
    const [rows] = await this.pool.execute<PlanRow[]>('SELECT * FROM plans WHERE id = ?', [id]);
    return rows[0] ? map(rows[0]) : null;
  }

  async findByCode(code: string): Promise<Plan | null> {
    const [rows] = await this.pool.execute<PlanRow[]>('SELECT * FROM plans WHERE code = ?', [code]);
    return rows[0] ? map(rows[0]) : null;
  }

  async listActive(): Promise<Plan[]> {
    const [rows] = await this.pool.execute<PlanRow[]>(
      'SELECT * FROM plans WHERE is_active = 1 ORDER BY id ASC',
    );
    return rows.map(map);
  }
}
