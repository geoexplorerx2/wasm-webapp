import 'dotenv/config';
import { Worker } from 'bullmq';
import { config } from '../config';
import { bootstrap } from '../bootstrap';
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

  const shutdown = async (signal: string): Promise<void> => {
    app.logger.info('shutting down', { signal });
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
