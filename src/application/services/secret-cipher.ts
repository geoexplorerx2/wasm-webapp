import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { PLACEHOLDER_MASTER_KEY } from '../../config';

/**
 * Application-layer AES-256-GCM encryption for signing secrets at rest.
 * Layout: iv(12) || ciphertext || auth-tag(16).
 * The master key is derived (SHA-256) from MASTER_KEY; no external KMS in Phase 1.
 */
export class SecretCipher {
  readonly keyId: string;
  private readonly key: Buffer;

  constructor(masterKey: string, keyId: string) {
    if (process.env.NODE_ENV === 'production') {
      const trimmed = masterKey?.trim() ?? '';
      if (!trimmed || trimmed === PLACEHOLDER_MASTER_KEY || trimmed.length < 16) {
        throw new Error(
          'Invalid MASTER_KEY for production: set an explicit non-default secret (>= 16 chars)',
        );
      }
    }
    this.keyId = keyId;
    this.key = createHash('sha256').update(masterKey).digest();
  }

  encrypt(plain: Buffer): Buffer {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    const ciphertext = Buffer.concat([cipher.update(plain), cipher.final()]);
    const tag = cipher.getAuthTag();
    return Buffer.concat([iv, ciphertext, tag]);
  }

  decrypt(blob: Buffer): Buffer {
    const iv = blob.subarray(0, 12);
    const tag = blob.subarray(blob.length - 16);
    const ciphertext = blob.subarray(12, blob.length - 16);
    const decipher = createDecipheriv('aes-256-gcm', this.key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  }
}
