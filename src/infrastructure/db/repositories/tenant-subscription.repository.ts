import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import type { TenantSubscription } from '../../../domain/entities';
import type { TenantSubscriptionRepository } from '../../../domain/ports/repositories';
import type { DbPool } from '../connection';

type SubRow = RowDataPacket & {
  id: number;
  tenant_id: number;
  plan_id: number;
  billing_status: TenantSubscription['billingStatus'];
  billing_provider_ref: string | null;
  current_period_start: string;
  current_period_end: string | null;
  created_at: string;
  updated_at: string;
};

function map(row: SubRow): TenantSubscription {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    planId: row.plan_id,
    billingStatus: row.billing_status,
    billingProviderRef: row.billing_provider_ref,
    currentPeriodStart: row.current_period_start,
    currentPeriodEnd: row.current_period_end,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class MySqlTenantSubscriptionRepository implements TenantSubscriptionRepository {
  constructor(private readonly pool: DbPool) {}

  async findByTenantId(tenantId: number): Promise<TenantSubscription | null> {
    const [rows] = await this.pool.execute<SubRow[]>(
      'SELECT * FROM tenant_subscriptions WHERE tenant_id = ? LIMIT 1',
      [tenantId],
    );
    return rows[0] ? map(rows[0]) : null;
  }

  async upsert(data: Omit<TenantSubscription, 'id' | 'createdAt' | 'updatedAt'>): Promise<TenantSubscription> {
    await this.pool.execute<ResultSetHeader>(
      `INSERT INTO tenant_subscriptions
         (tenant_id, plan_id, billing_status, billing_provider_ref, current_period_start, current_period_end)
       VALUES (?,?,?,?,?,?)
       ON DUPLICATE KEY UPDATE
         plan_id = VALUES(plan_id),
         billing_status = VALUES(billing_status),
         billing_provider_ref = VALUES(billing_provider_ref),
         current_period_start = VALUES(current_period_start),
         current_period_end = VALUES(current_period_end)`,
      [
        data.tenantId,
        data.planId,
        data.billingStatus,
        data.billingProviderRef,
        data.currentPeriodStart,
        data.currentPeriodEnd,
      ],
    );
    const sub = await this.findByTenantId(data.tenantId);
    if (!sub) throw new Error('Failed to load tenant subscription');
    return sub;
  }
}
