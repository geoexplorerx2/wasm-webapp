import type { ComputeAdapter } from '../../domain/ports/compute';

/**
 * Rule/filter expression evaluator. Delegates evaluation to the injected
 * ComputeAdapter port (C++ WASM with transparent TypeScript fallback for
 * JS-only operators like regex), keeping the application layer free of
 * infrastructure imports.
 */
export class RuleEvaluator {
  constructor(private readonly compute: ComputeAdapter) {}

  evaluate(expression: unknown, context: Record<string, unknown>): boolean {
    return this.compute.evaluateRule(expression, context);
  }

  /** Validate and parse a JSON payload for rule evaluation context. */
  parseContextPayload(body: Buffer): unknown {
    if (body.length === 0) return null;
    if (!this.compute.validateJsonPayload(body).valid) return null;
    try {
      return JSON.parse(body.toString('utf8')) as unknown;
    } catch {
      return null;
    }
  }

  /**
   * Apply a declarative JSON-AST transform rule (`pick`, `omit`, `set`/`merge`,
   * `rename`, `pipeline`) via the injected ComputeAdapter (WASM or node-crypto).
   */
  applyTransform(expression: unknown, payload: unknown): unknown {
    return this.compute.transformPayload(expression, payload);
  }
}
