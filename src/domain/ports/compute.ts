/**
 * ComputeAdapter port — the seam for performance-sensitive operations that can
 * be offloaded to C++/WebAssembly. Implementations:
 *   - WasmComputeAdapter   (src/infrastructure/compute/wasm-compute-adapter.ts)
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
}
