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
        return this.get(node.field, ctx) === node.value;
      case 'neq':
        return this.get(node.field, ctx) !== node.value;
      case 'contains':
        return String(this.get(node.field, ctx)).includes(String(node.value));
      case 'starts_with':
        return String(this.get(node.field, ctx)).startsWith(String(node.value));
      case 'ends_with':
        return String(this.get(node.field, ctx)).endsWith(String(node.value));
      case 'gt':
        return Number(this.get(node.field, ctx)) > Number(node.value);
      case 'gte':
        return Number(this.get(node.field, ctx)) >= Number(node.value);
      case 'lt':
        return Number(this.get(node.field, ctx)) < Number(node.value);
      case 'lte':
        return Number(this.get(node.field, ctx)) <= Number(node.value);
      case 'exists':
        return this.get(node.field, ctx) !== undefined;
      case 'regex':
        return new RegExp(String(node.value)).test(String(this.get(node.field, ctx)));
      default:
        return false;
    }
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
