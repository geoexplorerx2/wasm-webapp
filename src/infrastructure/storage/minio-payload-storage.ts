import { Client } from 'minio';
import { config } from '../../config';
import type { PayloadDescriptor, PayloadStorageRepository } from '../../domain/ports/infrastructure';

/**
 * MinIO (S3-compatible) payload storage. Constructing the Client does not
 * contact the server; network I/O happens lazily on putObject/getObject.
 */
export class MinioPayloadStorage implements PayloadStorageRepository {
  private readonly client: Client;
  private readonly bucket: string;
  private ensurePromise: Promise<void> | null = null;

  constructor() {
    this.client = new Client({
      endPoint: config.minio.endPoint,
      port: config.minio.port,
      useSSL: config.minio.useSSL,
      accessKey: config.minio.accessKey,
      secretKey: config.minio.secretKey,
    });
    this.bucket = config.minio.bucket;
  }

  private async ensureBucket(): Promise<void> {
    if (!this.ensurePromise) {
      this.ensurePromise = (async () => {
        const exists = await this.client.bucketExists(this.bucket);
        if (!exists) {
          await this.client.makeBucket(this.bucket);
        }
      })().catch((err) => {
        this.ensurePromise = null;
        throw err;
      });
    }
    await this.ensurePromise;
  }

  async putObject(key: string, data: Buffer, contentType: string): Promise<string> {
    await this.ensureBucket();
    await this.client.putObject(this.bucket, key, data, data.length, { 'Content-Type': contentType });
    return key;
  }

  async getObject(key: string): Promise<Buffer> {
    await this.ensureBucket();
    const stream = await this.client.getObject(this.bucket, key);
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }

  async removeObject(key: string): Promise<void> {
    await this.ensureBucket();
    await this.client.removeObject(this.bucket, key);
  }

  async resolve(descriptor: PayloadDescriptor): Promise<Buffer> {
    if (descriptor.driver === 'inline') {
      if (!descriptor.inline) throw new Error('Inline payload descriptor is missing its body');
      return descriptor.inline;
    }
    if (!descriptor.objectKey) throw new Error('MinIO payload descriptor is missing its object key');
    return this.getObject(descriptor.objectKey);
  }
}
