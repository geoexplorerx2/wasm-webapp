import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { ComputeAdapter } from '../../domain/ports/compute';

/**
 * Reference implementation using Node's built-in crypto. Used both as a
 * fallback when the WASM module is unavailable, and as the trusted oracle
 * against which the WASM adapter self-tests at startup.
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
}
