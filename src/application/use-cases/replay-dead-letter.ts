import type { DeliveryQueue, Logger } from '../../domain/ports/infrastructure';
import type { DeadLetterRepository, WebhookEventRepository } from '../../domain/ports/repositories';
import { ConflictError, ForbiddenError, NotFoundError } from '../../lib/errors';
import { nowUtc6 } from '../../lib/datetime';
import { uuidv7, type Uuid } from '../../lib/uuid';

export type ReplayDeadLetterHints = {
  deadLetterCreatedAt?: string;
  eventCreatedAt?: string;
};

/** One-click manual replay of a dead-lettered delivery (appends new attempts). */
export class ReplayDeadLetterUseCase {
  constructor(
    private readonly deadLetters: DeadLetterRepository,
    private readonly events: WebhookEventRepository,
    private readonly queue: DeliveryQueue,
    private readonly logger: Logger,
  ) {}

  async execute(
    deadLetterId: Uuid,
    tenantId?: number,
    hints?: ReplayDeadLetterHints,
  ): Promise<{ attemptId: Uuid }> {
    const dlq = await this.deadLetters.findById(deadLetterId, hints?.deadLetterCreatedAt);
    if (!dlq) throw new NotFoundError('Dead-letter entry not found');
    if (tenantId !== undefined && dlq.tenantId !== tenantId) {
      throw new ForbiddenError('Dead-letter entry does not belong to tenant');
    }
    if (dlq.status !== 'pending') throw new ConflictError('Dead-letter entry already resolved');

    const event = await this.events.findById(dlq.eventId, hints?.eventCreatedAt);
    if (!event) throw new NotFoundError('Source event not found');

    const attemptId = uuidv7();
    const attemptCreatedAt = nowUtc6();

    const claimed = await this.deadLetters.markReplayed(dlq.id, dlq.createdAt, nowUtc6(), attemptId);
    if (!claimed) {
      throw new ConflictError('Dead-letter entry already resolved');
    }

    try {
      await this.queue.enqueue({
        eventId: dlq.eventId,
        eventCreatedAt: event.createdAt,
        endpointId: dlq.endpointId,
        destinationId: dlq.destinationId,
        subscriptionId: dlq.subscriptionId,
        attemptId,
        attemptCreatedAt,
        attemptNumber: dlq.attemptsCount + 1,
        isReplay: true,
        replayParentAttemptId: dlq.lastAttemptId,
      });
    } catch (err) {
      // Reconcile DLQ row back to pending if enqueueing the replay job fails.
      try {
        await this.deadLetters.revertReplay(dlq.id, dlq.createdAt, attemptId);
      } catch (revertErr) {
        this.logger.error('failed to revert dead-letter after enqueue failure', {
          deadLetterId: dlq.id,
          attemptId,
          error: revertErr instanceof Error ? revertErr.message : String(revertErr),
        });
      }
      throw err;
    }

    await this.events.updateStatus(event.id, event.createdAt, 'replayed');

    this.logger.info('replayed dead-letter', { deadLetterId: dlq.id, attemptId, eventId: dlq.eventId });

    return { attemptId };
  }
}
