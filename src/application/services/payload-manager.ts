import type { StorageDriver, Uuid } from '../../domain/entities';
import type { ComputeAdapter, JsonValidationResult } from '../../domain/ports/compute';
import type { PayloadStorageRepository } from '../../domain/ports/infrastructure';

export type PreparedPayload = {
  driver: StorageDriver;
  inline: Buffer | null;
  objectKey: string | null;
  sizeBytes: number;
  hash: Buffer;
};

/**
 * Decides inline (MySQL) vs. MinIO storage based on the size threshold and
 * delegates object storage to PayloadStorageRepository.
 */
export class PayloadManager {
  constructor(
    private readonly storage: PayloadStorageRepository,
    private readonly compute: ComputeAdapter,
    private readonly thresholdBytes: number,
    private readonly keyPrefix: string,
  ) {}

  validateJson(body: Buffer, maxBytes?: number): JsonValidationResult {
    return this.compute.validateJsonPayload(body, maxBytes);
  }

  async prepare(eventId: Uuid, body: Buffer, contentType: string): Promise<PreparedPayload> {
    const hash = this.compute.sha256(body);
    if (body.length <= this.thresholdBytes) {
      return { driver: 'inline', inline: body, objectKey: null, sizeBytes: body.length, hash };
    }
    const key = `${this.keyPrefix}/${eventId}`;
    await this.storage.putObject(key, body, contentType);
    return { driver: 'minio', inline: null, objectKey: key, sizeBytes: body.length, hash };
  }

  async remove(objectKey: string): Promise<void> {
    await this.storage.removeObject(objectKey);
  }
}
