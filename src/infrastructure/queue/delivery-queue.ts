import { Queue } from 'bullmq';
import type { DeliveryJobData, DeliveryQueue } from '../../domain/ports/infrastructure';
import type { RedisOptions } from 'ioredis';

export class BullMqDeliveryQueue implements DeliveryQueue {
  private readonly queue: Queue<DeliveryJobData>;

  constructor(queueName: string, connection: RedisOptions) {
    // attempts: 1 => BullMQ does not auto-retry; retries are scheduled
    // explicitly by the worker via delayed re-enqueue (backoff).
    this.queue = new Queue<DeliveryJobData>(queueName, { connection });
  }

  async enqueue(job: DeliveryJobData, delayMs = 0): Promise<void> {
    await this.queue.add('deliver', job, {
      delay: delayMs,
      attempts: 1,
      removeOnComplete: true,
      removeOnFail: 10_000,
    });
  }

  async close(): Promise<void> {
    await this.queue.close();
  }
}
