import type { DeadLetterStatus } from '../../domain/entities';
import type { Logger } from '../../domain/ports/infrastructure';
import type { DeadLetterRepository } from '../../domain/ports/repositories';
import { ConflictError, ForbiddenError, NotFoundError } from '../../lib/errors';
import type { Uuid } from '../../lib/uuid';

/** Marks a pending dead-lettered delivery as discarded without replaying. */
export class DiscardDeadLetterUseCase {
  constructor(
    private readonly deadLetters: DeadLetterRepository,
    private readonly logger: Logger,
  ) {}

  async execute(deadLetterId: Uuid, tenantId?: number): Promise<{ deadLetterId: Uuid; status: DeadLetterStatus }> {
    const dlq = await this.deadLetters.findById(deadLetterId);
    if (!dlq) throw new NotFoundError('Dead-letter entry not found');
    if (tenantId !== undefined && dlq.tenantId !== tenantId) {
      throw new ForbiddenError('Dead-letter entry does not belong to tenant');
    }
    if (dlq.status !== 'pending') throw new ConflictError('Dead-letter entry already resolved');

    await this.deadLetters.markDiscarded(dlq.id, dlq.createdAt);
    this.logger.info('discarded dead-letter', { deadLetterId: dlq.id, eventId: dlq.eventId });

    return { deadLetterId: dlq.id, status: 'discarded' };
  }
}
