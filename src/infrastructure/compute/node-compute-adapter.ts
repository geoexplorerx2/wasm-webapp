import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { ComputeAdapter, JsonValidationResult } from '../../domain/ports/compute';

type RuleNode = {
  op: string;
  field?: string;
  value?: unknown;
  operands?: RuleNode[];
  operand?: RuleNode;
};

/**
 * Reference implementation using Node's built-in crypto and TypeScript AST
 * evaluation. Used both as a fallback when the WASM module is unavailable or
 * an expression uses JS-only features (like regex), and as the trusted oracle
 * against which WasmComputeAdapter self-tests at startup.
 */
export class NodeCryptoComputeAdapter implements ComputeAdapter {
  readonly name = 'node-crypto';

  sha256(data: Buffer): Buffer {
    return createHash('sha256').update(data).digest();
  }

  hmacSha256(key: Buffer, data: Buffer): Buffer {
    return createHmac('sha256', key).update(data).digest();
  }

  constantTimeEqual(a: Buffer, b: Buffer): boolean {
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  }

  verifyHmacSha256(key: Buffer, data: Buffer, signature: Buffer): boolean {
    const expected = this.hmacSha256(key, data);
    return this.constantTimeEqual(expected, signature);
  }

  validateJsonPayload(payload: Buffer, maxBytes = 0): JsonValidationResult {
    if (payload.length === 0) {
      return { valid: false, error: 'Payload is empty' };
    }
    if (maxBytes > 0 && payload.length > maxBytes) {
      return { valid: false, error: 'Payload exceeds max allowed bytes' };
    }
    try {
      JSON.parse(payload.toString('utf8'));
      return { valid: true };
    } catch (err) {
      return { valid: false, error: err instanceof Error ? err.message : 'Malformed JSON' };
    }
  }

  evaluateRule(expression: unknown, context: Record<string, unknown>): boolean {
    if (!expression || typeof expression !== 'object') return false;
    return this.evalNode(expression as RuleNode, context);
  }

  private evalNode(node: RuleNode, ctx: Record<string, unknown>): boolean {
    switch (node.op) {
      case 'and':
        return (node.operands ?? []).every((n) => this.evalNode(n, ctx));
      case 'or':
        return (node.operands ?? []).some((n) => this.evalNode(n, ctx));
      case 'not':
        return !this.evalNode(node.operand as RuleNode, ctx);
      case 'eq':
        return this.strictEqual(this.get(node.field, ctx), node.value);
      case 'neq':
        return !this.strictEqual(this.get(node.field, ctx), node.value);
      case 'in':
      case 'not_in': {
        const a = this.get(node.field, ctx);
        const found = Array.isArray(node.value) && node.value.some((item) => this.strictEqual(a, item));
        return node.op === 'in' ? found : !found;
      }
      case 'contains': {
        const a = this.get(node.field, ctx);
        return typeof a === 'string' && typeof node.value === 'string' && a.includes(node.value);
      }
      case 'starts_with': {
        const a = this.get(node.field, ctx);
        return typeof a === 'string' && typeof node.value === 'string' && a.startsWith(node.value);
      }
      case 'ends_with': {
        const a = this.get(node.field, ctx);
        return typeof a === 'string' && typeof node.value === 'string' && a.endsWith(node.value);
      }
      case 'gt':
      case 'gte':
      case 'lt':
      case 'lte': {
        const a = this.get(node.field, ctx);
        const b = node.value;
        if (typeof a !== 'number' || !Number.isFinite(a) || typeof b !== 'number' || !Number.isFinite(b)) {
          return false;
        }
        if (node.op === 'gt') return a > b;
        if (node.op === 'gte') return a >= b;
        if (node.op === 'lt') return a < b;
        return a <= b;
      }
      case 'exists':
        return this.get(node.field, ctx) !== undefined;
      case 'regex': {
        const a = this.get(node.field, ctx);
        if (typeof a !== 'string' || typeof node.value !== 'string') return false;
        try {
          return new RegExp(node.value).test(a);
        } catch {
          return false;
        }
      }
      default:
        return false;
    }
  }

  transformPayload(expression: unknown, payload: unknown): unknown {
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
          current = this.transformPayload(step, current);
        }
        return current;
      }
      default:
        return payload;
    }
  }

  addScaled(a: number, b: number, scale: number): number {
    return ((Math.trunc(a) + Math.trunc(b)) * Math.trunc(scale)) | 0;
  }

  fibonacci(n: number): number {
    const target = Math.trunc(n);
    if (target <= 0) return 0;
    if (target === 1) return 1;
    let prev = 0;
    let curr = 1;
    for (let i = 2; i <= target; i++) {
      const next = (prev + curr) | 0;
      prev = curr;
      curr = next;
    }
    return curr;
  }

  private strictEqual(a: unknown, b: unknown): boolean {
    if (a === undefined || b === undefined) return false;
    if (a === null || b === null) return a === b;
    if (typeof a !== typeof b) return false;
    if (typeof a === 'string' || typeof a === 'number' || typeof a === 'boolean') {
      return a === b;
    }
    return false;
  }

  private get(field: string | undefined, ctx: Record<string, unknown>): unknown {
    if (!field) return undefined;
    let current: unknown = ctx;
    for (const part of field.split('.')) {
      if (current === null || typeof current !== 'object') return undefined;
      current = (current as Record<string, unknown>)[part];
    }
    return current;
  }
}
