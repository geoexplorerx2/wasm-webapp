import { randomBytes } from 'node:crypto';

/** A UUID represented as a 32-char lowercase hex string (stored as BINARY(16)). */
export type Uuid = string;

/** Generate a time-ordered UUIDv7 as a 32-char lowercase hex string. */
export function uuidv7(): Uuid {
  const bytes = randomBytes(16);
  let ts = BigInt(Date.now());
  // Bytes 0..5: 48-bit big-endian unix timestamp in milliseconds.
  const mask = BigInt(0xff);
  const shift = BigInt(8);
  for (let i = 5; i >= 0; i--) {
    bytes[i] = Number(ts & mask);
    ts >>= shift;
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x70; // version 7 (0b0111)
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // variant (0b10)
  return bytes.toString('hex');
}

/** Convert a UUID hex string to its 16-byte Buffer form (for BINARY(16) columns). */
export function uuidToBuffer(uuid: Uuid): Buffer {
  return Buffer.from(uuid, 'hex');
}

/** Convert a 16-byte Buffer read from BINARY(16) back to a hex string. */
export function bufferToUuid(buf: Buffer | Uint8Array): Uuid {
  return Buffer.from(buf).toString('hex');
}

/** Extract the millisecond timestamp embedded at the front of a UUIDv7. */
export function uuidv7TimestampMs(uuid: Uuid): number {
  return Number(BigInt(`0x${uuid.slice(0, 12)}`));
}

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** Generate a 26-character Crockford Base32 ULID. */
export function ulid(): string {
  let ts = Date.now();
  const timeChars = new Array<string>(10);
  for (let i = 9; i >= 0; i--) {
    timeChars[i] = CROCKFORD[ts % 32];
    ts = Math.floor(ts / 32);
  }
  const rand = randomBytes(16);
  const randChars = new Array<string>(16);
  for (let i = 0; i < 16; i++) {
    randChars[i] = CROCKFORD[rand[i] & 31];
  }
  return timeChars.join('') + randChars.join('');
}
