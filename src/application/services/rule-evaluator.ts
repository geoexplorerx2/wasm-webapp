import type { ComputeAdapter } from '../../domain/ports/compute';
import { NodeCryptoComputeAdapter } from '../../infrastructure/compute/node-compute-adapter';

/**
 * Rule/filter expression evaluator. Delegates evaluation to the injected
 * ComputeAdapter (C++ WASM with transparent TypeScript fallback for JS-only
 * operators like regex), keeping the application layer decoupled from WASM.
 */
export class RuleEvaluator {
  private readonly compute: ComputeAdapter;

  constructor(compute?: ComputeAdapter) {
    this.compute = compute ?? new NodeCryptoComputeAdapter();
  }

  evaluate(expression: unknown, context: Record<string, unknown>): boolean {
    return this.compute.evaluateRule(expression, context);
  }
}
