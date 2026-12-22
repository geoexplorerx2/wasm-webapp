import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import type { Subscription } from '../../../domain/entities';
import type { SubscriptionRepository } from '../../../domain/ports/repositories';
import type { DbPool } from '../connection';
import { mapRateLimit, mapRetryPolicy } from '../json-mappers';
import type { RateLimit, RetryPolicy } from '../../../domain/value-objects';

type SubscriptionRow = RowDataPacket & {
  id: number;
  tenant_id: number;
  endpoint_id: number;
  destination_id: number;
  enabled: number;
  filter_rule_id: number | null;
  validation_rule_id: number | null;
  transform_rule_id?: number | null;
  retry_policy: RetryPolicy | null;
  rate_limit: RateLimit | null;
  created_at: string;
  updated_at: string;
};

function map(row: SubscriptionRow): Subscription {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    endpointId: row.endpoint_id,
    destinationId: row.destination_id,
    enabled: row.enabled === 1,
    filterRuleId: row.filter_rule_id,
    validationRuleId: row.validation_rule_id,
    transformRuleId: row.transform_rule_id ?? null,
    retryPolicy: row.retry_policy ? mapRetryPolicy(row.retry_policy) : null,
    rateLimit: mapRateLimit(row.rate_limit),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class MySqlSubscriptionRepository implements SubscriptionRepository {
  constructor(private readonly pool: DbPool) {}

  async findById(id: number): Promise<Subscription | null> {
    const [rows] = await this.pool.execute<SubscriptionRow[]>('SELECT * FROM subscriptions WHERE id = ?', [id]);
    return rows[0] ? map(rows[0]) : null;
  }

  async findByEndpointAndDestination(endpointId: number, destinationId: number): Promise<Subscription | null> {
    const [rows] = await this.pool.execute<SubscriptionRow[]>(
      'SELECT * FROM subscriptions WHERE endpoint_id = ? AND destination_id = ?',
      [endpointId, destinationId],
    );
    return rows[0] ? map(rows[0]) : null;
  }

  async listActiveByEndpoint(endpointId: number): Promise<Subscription[]> {
    const [rows] = await this.pool.execute<SubscriptionRow[]>(
      'SELECT * FROM subscriptions WHERE endpoint_id = ? AND enabled = 1',
      [endpointId],
    );
    return rows.map(map);
  }

  async listByTenant(
    tenantId: number,
    filter?: { endpointId?: number; destinationId?: number },
  ): Promise<Subscription[]> {
    const where = ['tenant_id = ?'];
    const params: Array<string | number | Buffer | null> = [tenantId];
    if (filter?.endpointId !== undefined) {
      where.push('endpoint_id = ?');
      params.push(filter.endpointId);
    }
    if (filter?.destinationId !== undefined) {
      where.push('destination_id = ?');
      params.push(filter.destinationId);
    }
    const [rows] = await this.pool.execute<SubscriptionRow[]>(
      `SELECT * FROM subscriptions WHERE ${where.join(' AND ')} ORDER BY id DESC`,
      params,
    );
    return rows.map(map);
  }

  async create(data: Omit<Subscription, 'id' | 'createdAt' | 'updatedAt'>): Promise<Subscription> {
    const [res] = await this.pool.execute<ResultSetHeader>(
      `INSERT INTO subscriptions
         (tenant_id, endpoint_id, destination_id, enabled, filter_rule_id, validation_rule_id, transform_rule_id,
          retry_policy, rate_limit)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      [
        data.tenantId,
        data.endpointId,
        data.destinationId,
        data.enabled ? 1 : 0,
        data.filterRuleId,
        data.validationRuleId,
        data.transformRuleId,
        data.retryPolicy ? JSON.stringify(data.retryPolicy) : null,
        data.rateLimit ? JSON.stringify(data.rateLimit) : null,
      ],
    );
    const created = await this.findById(res.insertId);
    if (!created) throw new Error('Failed to load created subscription');
    return created;
  }

  async update(
    id: number,
    tenantId: number,
    patch: Partial<Omit<Subscription, 'id' | 'tenantId' | 'endpointId' | 'destinationId' | 'createdAt' | 'updatedAt'>>,
  ): Promise<Subscription | null> {
    const mapCols: Record<string, [string, (v: unknown) => string | number | Buffer | null]> = {
      enabled: ['enabled', (v) => (v ? 1 : 0)],
      filterRuleId: ['filter_rule_id', (v) => (v === null ? null : Number(v))],
      validationRuleId: ['validation_rule_id', (v) => (v === null ? null : Number(v))],
      transformRuleId: ['transform_rule_id', (v) => (v === null ? null : Number(v))],
      retryPolicy: ['retry_policy', (v) => (v ? JSON.stringify(v) : null)],
      rateLimit: ['rate_limit', (v) => (v ? JSON.stringify(v) : null)],
    };
    const sets: string[] = [];
    const values: Array<string | number | Buffer | null> = [];
    for (const [k, v] of Object.entries(patch)) {
      if (v === undefined || !mapCols[k]) continue;
      const [col, ser] = mapCols[k];
      sets.push(`${col} = ?`);
      values.push(ser(v));
    }
    if (sets.length === 0) {
      const existing = await this.findById(id);
      return existing && existing.tenantId === tenantId ? existing : null;
    }
    values.push(id, tenantId);
    const [res] = await this.pool.execute<ResultSetHeader>(
      `UPDATE subscriptions SET ${sets.join(', ')} WHERE id = ? AND tenant_id = ?`,
      values,
    );
    if (res.affectedRows === 0) return null;
    return this.findById(id);
  }

  async delete(id: number, tenantId: number): Promise<boolean> {
    const [res] = await this.pool.execute<ResultSetHeader>(
      'DELETE FROM subscriptions WHERE id = ? AND tenant_id = ?',
      [id, tenantId],
    );
    return res.affectedRows > 0;
  }
}
