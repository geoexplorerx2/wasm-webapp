import type { ComputeAdapter } from '../../domain/ports/compute';

/**
 * Signing/verification backed by the ComputeAdapter (WASM or node-crypto).
 * Supports the HMAC-SHA256 scheme used by the schema's signing_algorithm column.
 */
export class SigningService {
  constructor(private readonly compute: ComputeAdapter) {}

  verify(algorithm: string, secret: Buffer, signature: Buffer, payload: Buffer): boolean {
    switch (algorithm) {
      case 'hmac-sha256':
      case 'hmac_sha256': {
        const expected = this.compute.hmacSha256(secret, payload);
        return this.compute.constantTimeEqual(expected, signature);
      }
      default:
        return false;
    }
  }

  sign(algorithm: string, secret: Buffer, payload: Buffer): Buffer {
    switch (algorithm) {
      case 'hmac-sha256':
      case 'hmac_sha256':
        return this.compute.hmacSha256(secret, payload);
      default:
        throw new Error(`Unsupported signing algorithm: ${algorithm}`);
    }
  }
}
