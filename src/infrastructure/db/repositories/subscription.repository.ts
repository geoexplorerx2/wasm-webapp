import type { RowDataPacket } from 'mysql2/promise';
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
}
