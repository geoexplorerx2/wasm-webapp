import type { DeliveryAttempt, EventStatus } from '../../domain/entities';

const PRESERVED_WHILE_IN_FLIGHT = new Set<EventStatus>([
  'partial',
  'delivered',
  'dead_letter',
  'replayed',
]);

/**
 * Derives the aggregate `webhook_events.status` from the latest attempt per
 * destination and the endpoint's active subscriptions, ensuring concurrent or
 * later deliveries never clobber terminal/partial states.
 */
export function aggregateEventStatus(
  attempts: DeliveryAttempt[],
  expectedDestinationIds: number[],
  currentStatus: EventStatus,
): EventStatus {
  const latestByDest = new Map<number, DeliveryAttempt>();
  for (const a of attempts) {
    const prev = latestByDest.get(a.destinationId);
    if (
      !prev ||
      a.attemptNumber > prev.attemptNumber ||
      (a.attemptNumber === prev.attemptNumber && a.createdAt > prev.createdAt)
    ) {
      latestByDest.set(a.destinationId, a);
    }
  }

  let successCount = 0;
  let deadLetterCount = 0;
  let inProgressCount = 0;

  for (const attempt of latestByDest.values()) {
    if (attempt.status === 'success' || attempt.status === 'skipped') {
      successCount++;
    } else if (attempt.status === 'dead_letter') {
      deadLetterCount++;
    } else {
      // 'scheduled' | 'in_flight' | 'failed' (retry pending)
      inProgressCount++;
    }
  }

  let missingExpected = 0;
  for (const destId of expectedDestinationIds) {
    if (!latestByDest.has(destId)) {
      missingExpected++;
    }
  }

  if (latestByDest.size === 0 && missingExpected === 0) {
    return currentStatus;
  }

  if (inProgressCount > 0 || missingExpected > 0) {
    return PRESERVED_WHILE_IN_FLIGHT.has(currentStatus) ? currentStatus : 'delivering';
  }

  if (successCount > 0 && deadLetterCount > 0) {
    return 'partial';
  }
  if (deadLetterCount > 0) {
    return 'dead_letter';
  }
  return 'delivered';
}
