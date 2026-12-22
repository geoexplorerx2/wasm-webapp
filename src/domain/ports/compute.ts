export type JsonValidationResult = {
  valid: boolean;
  error?: string;
};

/**
 * ComputeAdapter port — the seam for performance-sensitive operations that can
 * be offloaded to C++/WebAssembly. Implementations:
 *   - WasmComputeAdapter       (src/infrastructure/compute/wasm-compute-adapter.ts)
 *   - NodeCryptoComputeAdapter (src/infrastructure/compute/node-compute-adapter.ts)
 */
export interface ComputeAdapter {
  /** Stable name of the backend (used in logs / diagnostics). */
  readonly name: string;

  /** SHA-256 digest (32 bytes) of the input. */
  sha256(data: Buffer): Buffer;

  /** HMAC-SHA256 (32 bytes) of `data` keyed by `key`. */
  hmacSha256(key: Buffer, data: Buffer): Buffer;

  /** Constant-time comparison of two byte strings. */
  constantTimeEqual(a: Buffer, b: Buffer): boolean;

  /** Compute HMAC-SHA256 and compare against `signature` in constant time. */
  verifyHmacSha256(key: Buffer, data: Buffer, signature: Buffer): boolean;

  /** Validate non-empty UTF-8 JSON payload and optional byte-size ceiling. */
  validateJsonPayload(payload: Buffer, maxBytes?: number): JsonValidationResult;

  /** Evaluate a JSON-AST filter/validation rule against a context object. */
  evaluateRule(expression: unknown, context: Record<string, unknown>): boolean;

  /** Apply a declarative JSON-AST transform rule to a parsed JSON payload. */
  transformPayload(expression: unknown, payload: unknown): unknown;

  /** Diagnostic math helper: (a + b) * scale. */
  addScaled(a: number, b: number, scale: number): number;

  /** Diagnostic math helper: nth Fibonacci number. */
  fibonacci(n: number): number;
}
