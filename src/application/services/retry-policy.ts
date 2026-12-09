import type { ErrorClass } from '../../domain/entities';
import type { RetryPolicy } from '../../domain/value-objects';

/** Compute the backoff delay (ms) for a given retry attempt number. */
export function computeBackoff(policy: RetryPolicy, attemptNumber: number): number {
  const b = policy.backoff;
  if (b.type === 'fixed') return b.baseMs;
  const delay = Math.min(b.baseMs * Math.pow(b.factor, Math.max(0, attemptNumber - 1)), b.maxMs);
  return b.jitter ? Math.floor(delay * (0.5 + Math.random() * 0.5)) : Math.floor(delay);
}

/** Whether an error class is retryable under a retry policy. */
export function isRetryable(policy: RetryPolicy, errorClass: ErrorClass): boolean {
  return policy.retryOn.includes(errorClass);
}
