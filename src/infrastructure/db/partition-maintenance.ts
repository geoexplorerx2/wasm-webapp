import type { RowDataPacket } from 'mysql2/promise';
import type { Logger } from '../../domain/ports/infrastructure';
import type { DbPool } from './connection';

export const PARTITIONED_TABLES = [
  'webhook_events',
  'delivery_attempts',
  'dead_letter_events',
] as const;

export type PartitionedTable = (typeof PARTITIONED_TABLES)[number];

export type PartitionMaintenanceOptions = {
  monthsAhead?: number;
  dropExpired?: boolean;
  retainMonths?: number;
  logger?: Logger;
};

/**
 * Computes a safe minimum retention window (in months) across all active plans
 * and tenant quota overrides so dropping expired partitions never violates an
 * active tenant's retentionDays entitlement.
 */
export async function resolveMinRetentionMonths(pool: DbPool): Promise<number> {
  const [rows] = await pool.execute<Array<RowDataPacket & { max_days: number | null }>>(
    `SELECT GREATEST(
       COALESCE((
         SELECT MAX(COALESCE(
           CAST(JSON_UNQUOTE(JSON_EXTRACT(quota_limits, '$.retention_days')) AS UNSIGNED),
           CAST(JSON_UNQUOTE(JSON_EXTRACT(quota_limits, '$.retentionDays')) AS UNSIGNED),
           0
         )) FROM plans WHERE is_active = 1
       ), 0),
       COALESCE((
         SELECT MAX(COALESCE(
           CAST(JSON_UNQUOTE(JSON_EXTRACT(quota_limits, '$.retention_days')) AS UNSIGNED),
           CAST(JSON_UNQUOTE(JSON_EXTRACT(quota_limits, '$.retentionDays')) AS UNSIGNED),
           0
         )) FROM tenants WHERE status != 'deleted' AND quota_limits IS NOT NULL
       ), 0)
     ) AS max_days`,
  );
  const maxDays = Number(rows[0]?.max_days ?? 90);
  if (!Number.isFinite(maxDays) || maxDays <= 0) return 3;
  return Math.max(1, Math.ceil(maxDays / 30));
}

/**
 * Ensures future monthly RANGE COLUMNS(created_at) partitions exist for all
 * log tables via `sp_ensure_future_partitions`, and optionally drops expired
 * partitions via `sp_drop_expired_partitions` respecting retentionDays.
 */
export async function runPartitionMaintenance(
  pool: DbPool,
  opts: PartitionMaintenanceOptions = {},
): Promise<{ ensuredTables: string[]; droppedTables: string[]; retainMonths: number | null }> {
  const monthsAhead = Math.max(1, Math.trunc(opts.monthsAhead ?? 12));
  const ensuredTables: string[] = [];
  const droppedTables: string[] = [];

  for (const table of PARTITIONED_TABLES) {
    await pool.execute('CALL sp_ensure_future_partitions(?, ?)', [table, monthsAhead]);
    ensuredTables.push(table);
    opts.logger?.info('ensured future partitions', { table, monthsAhead });
  }

  let retainMonths: number | null = null;
  if (opts.dropExpired) {
    const derived = await resolveMinRetentionMonths(pool);
    retainMonths = opts.retainMonths
      ? Math.max(derived, Math.trunc(opts.retainMonths))
      : derived;

    for (const table of PARTITIONED_TABLES) {
      await pool.execute('CALL sp_drop_expired_partitions(?, ?)', [table, retainMonths]);
      droppedTables.push(table);
      opts.logger?.info('dropped expired partitions', { table, retainMonths });
    }
  }

  return { ensuredTables, droppedTables, retainMonths };
}
