import 'dotenv/config';
import { closePool, createPool } from '../src/infrastructure/db/connection';
import { runPartitionMaintenance } from '../src/infrastructure/db/partition-maintenance';

function parseIntArg(flag: string): number | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx === -1 || idx + 1 >= process.argv.length) return undefined;
  const n = Number.parseInt(process.argv[idx + 1], 10);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

async function main(): Promise<void> {
  const monthsAhead =
    parseIntArg('--months-ahead') ??
    (process.env.PARTITION_MONTHS_AHEAD ? Number.parseInt(process.env.PARTITION_MONTHS_AHEAD, 10) : 12);
  const retainMonths =
    parseIntArg('--retain-months') ??
    (process.env.PARTITION_RETAIN_MONTHS ? Number.parseInt(process.env.PARTITION_RETAIN_MONTHS, 10) : undefined);
  const dropExpired =
    process.argv.includes('--drop-expired') || process.env.PARTITION_DROP_EXPIRED === 'true';

  const pool = createPool();
  try {
    const result = await runPartitionMaintenance(pool, {
      monthsAhead,
      dropExpired,
      retainMonths,
      logger: console,
    });
    console.log('[partition-maintenance] complete', result);
  } finally {
    await closePool(pool);
  }
}

main().catch((err) => {
  console.error('[partition-maintenance] failed', err);
  process.exit(1);
});
