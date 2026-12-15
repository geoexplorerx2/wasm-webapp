import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import type { Tenant } from '../../../domain/entities';
import type { TenantRepository } from '../../../domain/ports/repositories';
import type { DbPool } from '../connection';
import { mapQuotaLimits } from '../json-mappers';
import type { QuotaLimits } from '../../../domain/value-objects';

type TenantRow = RowDataPacket & {
  id: number;
  ulid: string;
  name: string;
  slug: string;
  plan_id: number | null;
  status: Tenant['status'];
  locale: string;
  timezone: string;
  quota_limits: QuotaLimits | null;
  metadata: unknown | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
};

function map(row: TenantRow): Tenant {
  return {
    id: row.id,
    ulid: row.ulid,
    name: row.name,
    slug: row.slug,
    planId: row.plan_id,
    status: row.status,
    locale: row.locale,
    timezone: row.timezone,
    quotaLimits: row.quota_limits ? mapQuotaLimits(row.quota_limits) : null,
    metadata: row.metadata,
    deletedAt: row.deleted_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class MySqlTenantRepository implements TenantRepository {
  constructor(private readonly pool: DbPool) {}

  async findById(id: number): Promise<Tenant | null> {
    const [rows] = await this.pool.execute<TenantRow[]>('SELECT * FROM tenants WHERE id = ?', [id]);
    return rows[0] ? map(rows[0]) : null;
  }

  async findByUlid(ulid: string): Promise<Tenant | null> {
    const [rows] = await this.pool.execute<TenantRow[]>('SELECT * FROM tenants WHERE ulid = ?', [ulid]);
    return rows[0] ? map(rows[0]) : null;
  }

  async create(data: Omit<Tenant, 'id' | 'deletedAt' | 'createdAt' | 'updatedAt'>): Promise<Tenant> {
    const [res] = await this.pool.execute<ResultSetHeader>(
      `INSERT INTO tenants (ulid, name, slug, plan_id, status, locale, timezone, quota_limits, metadata)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      [
        data.ulid,
        data.name,
        data.slug,
        data.planId,
        data.status,
        data.locale,
        data.timezone,
        data.quotaLimits ? JSON.stringify(data.quotaLimits) : null,
        data.metadata ? JSON.stringify(data.metadata) : null,
      ],
    );
    const created = await this.findById(res.insertId);
    if (!created) throw new Error('Failed to load created tenant');
    return created;
  }

  async updatePlan(tenantId: number, planId: number): Promise<Tenant | null> {
    const [res] = await this.pool.execute<ResultSetHeader>(
      'UPDATE tenants SET plan_id = ? WHERE id = ?',
      [planId, tenantId],
    );
    if (res.affectedRows === 0) return null;
    return this.findById(tenantId);
  }

  async updateLocalization(
    tenantId: number,
    patch: { locale?: string; timezone?: string },
  ): Promise<Tenant | null> {
    const sets: string[] = [];
    const values: Array<string | number> = [];
    if (patch.locale !== undefined) {
      sets.push('locale = ?');
      values.push(patch.locale);
    }
    if (patch.timezone !== undefined) {
      sets.push('timezone = ?');
      values.push(patch.timezone);
    }
    if (sets.length === 0) return this.findById(tenantId);
    values.push(tenantId);
    const [res] = await this.pool.execute<ResultSetHeader>(
      `UPDATE tenants SET ${sets.join(', ')} WHERE id = ?`,
      values,
    );
    if (res.affectedRows === 0) return null;
    return this.findById(tenantId);
  }
}
