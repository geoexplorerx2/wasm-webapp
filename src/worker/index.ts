import 'dotenv/config';
import { Worker } from 'bullmq';
import { config } from '../config';
import { bootstrap } from '../bootstrap';
import { runPartitionMaintenance } from '../infrastructure/db/partition-maintenance';
import { bullMqConnection } from '../infrastructure/redis/client';
import type { DeliveryJobData } from '../domain/ports/infrastructure';

async function main(): Promise<void> {
  const app = await bootstrap();

  const worker = new Worker<DeliveryJobData>(
    config.queue.deliveryQueueName,
    async (job) => {
      await app.useCases.processDelivery.execute(job.data);
    },
    { connection: bullMqConnection(), concurrency: config.queue.workerConcurrency },
  );

  worker.on('completed', (job) => {
    app.logger.info('delivery job completed', { jobId: job.id, eventId: job.data.eventId });
  });
  worker.on('failed', (job, err) => {
    app.logger.error('delivery job failed', { jobId: job?.id, error: err.message });
  });
  worker.on('error', (err) => {
    app.logger.error('worker error', { error: err.message });
  });

  const monthsAhead = process.env.PARTITION_MONTHS_AHEAD
    ? Number.parseInt(process.env.PARTITION_MONTHS_AHEAD, 10)
    : 12;
  const dropExpired = process.env.PARTITION_DROP_EXPIRED === 'true';
  const retainMonths = process.env.PARTITION_RETAIN_MONTHS
    ? Number.parseInt(process.env.PARTITION_RETAIN_MONTHS, 10)
    : undefined;

  const maintainPartitions = async (): Promise<void> => {
    try {
      await runPartitionMaintenance(app.pool, {
        monthsAhead,
        dropExpired,
        retainMonths,
        logger: app.logger,
      });
    } catch (err) {
      app.logger.warn('partition maintenance skipped/failed', {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  };

  // Run once on startup and daily thereafter to prevent the 2028-01-01 partition cliff.
  await maintainPartitions();
  const maintenanceTimer = setInterval(() => void maintainPartitions(), 24 * 60 * 60 * 1000);
  maintenanceTimer.unref();

  const shutdown = async (signal: string): Promise<void> => {
    app.logger.info('shutting down', { signal });
    clearInterval(maintenanceTimer);
    await worker.close();
    await app.close();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  app.logger.info('delivery worker started', {
    queue: config.queue.deliveryQueueName,
    concurrency: config.queue.workerConcurrency,
    compute: app.compute.name,
  });
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('worker failed to start', err);
  process.exit(1);
});
