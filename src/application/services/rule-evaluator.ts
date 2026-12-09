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
   * `rename`, `pipeline`) to a parsed JSON object payload.
   */
  applyTransform(expression: unknown, payload: unknown): unknown {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return payload;
    }
    if (!expression || typeof expression !== 'object') {
      return payload;
    }
    const obj = { ...(payload as Record<string, unknown>) };
    const node = expression as Record<string, unknown>;
    const op = typeof node.op === 'string' ? node.op : '';

    switch (op) {
      case 'pick': {
        const fields = Array.isArray(node.fields) ? node.fields.map(String) : [];
        const out: Record<string, unknown> = {};
        for (const f of fields) {
          if (f in obj) out[f] = obj[f];
        }
        return out;
      }
      case 'omit': {
        const fields = Array.isArray(node.fields) ? node.fields.map(String) : [];
        for (const f of fields) {
          delete obj[f];
        }
        return obj;
      }
      case 'set':
      case 'merge': {
        if (node.values && typeof node.values === 'object' && !Array.isArray(node.values)) {
          Object.assign(obj, node.values as Record<string, unknown>);
        }
        return obj;
      }
      case 'rename': {
        if (node.mapping && typeof node.mapping === 'object' && !Array.isArray(node.mapping)) {
          for (const [from, to] of Object.entries(node.mapping as Record<string, unknown>)) {
            if (typeof to === 'string' && from in obj) {
              obj[to] = obj[from];
              delete obj[from];
            }
          }
        }
        return obj;
      }
      case 'pipeline': {
        const steps = Array.isArray(node.steps) ? node.steps : [];
        let current: unknown = obj;
        for (const step of steps) {
          current = this.applyTransform(step, current);
        }
        return current;
      }
      default:
        return payload;
    }
  }
}
