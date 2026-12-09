/**
 * Rule/filter expression evaluator. Interprets the JSON AST stored in
 * rules.expression against a flattened context (event type, headers, metadata).
 *
 * This is the TypeScript reference implementation. It sits behind the same
 * ComputeAdapter-style seam as signing, so it can later be moved into the C++
 * WASM module without changing callers.
 *
 * Supported ops: and, or, not, eq, neq, contains, gt, gte, lt, lte, exists, regex.
 * Fields use dot notation (e.g. "metadata.sourceIp").
 */

type RuleNode = {
  op: string;
  field?: string;
  value?: unknown;
  operands?: RuleNode[];
  operand?: RuleNode;
};

export class RuleEvaluator {
  evaluate(expression: unknown, context: Record<string, unknown>): boolean {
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
