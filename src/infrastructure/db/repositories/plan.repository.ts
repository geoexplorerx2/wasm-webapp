import type { RowDataPacket } from 'mysql2/promise';
import type { Plan } from '../../../domain/entities';
import type { PlanRepository } from '../../../domain/ports/repositories';
import type { DbPool } from '../connection';
import { mapPrice, mapQuotaLimits } from '../json-mappers';
import { DEFAULT_DBAAS_LIMITS, type DbEngine, type Price, type QuotaLimits } from '../../../domain/value-objects';

type PlanRow = RowDataPacket & {
  id: number;
  code: string;
  name: string;
  description: string | null;
  quota_limits: QuotaLimits;
  price: Price | null;
  max_db_instances?: number;
  max_db_storage_gb?: number;
  max_db_memory_mb?: number;
  allowed_db_engines?: DbEngine[] | string;
  backup_retention_days?: number;
  is_active: number;
  created_at: string;
  updated_at: string;
};

function parseEngines(raw: unknown): DbEngine[] {
  if (Array.isArray(raw)) return raw as DbEngine[];
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) return parsed as DbEngine[];
    } catch {
      // fall through
    }
  }
  return [...DEFAULT_DBAAS_LIMITS.allowedDbEngines];
}

function map(row: PlanRow): Plan {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description,
    quotaLimits: mapQuotaLimits(row.quota_limits),
    dbaasLimits: {
      maxDbInstances: row.max_db_instances ?? DEFAULT_DBAAS_LIMITS.maxDbInstances,
      maxDbStorageGb: row.max_db_storage_gb ?? DEFAULT_DBAAS_LIMITS.maxDbStorageGb,
      maxDbMemoryMb: row.max_db_memory_mb ?? DEFAULT_DBAAS_LIMITS.maxDbMemoryMb,
      allowedDbEngines: parseEngines(row.allowed_db_engines),
      backupRetentionDays: row.backup_retention_days ?? DEFAULT_DBAAS_LIMITS.backupRetentionDays,
    },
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
