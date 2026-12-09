import type { ComputeAdapter } from '../../domain/ports/compute';
import { loadWasm, type LoadedWasm } from './wasm-loader';

/**
 * WASM-backed compute adapter. On construction it self-tests its SHA-256 and
 * HMAC-SHA256 against the trusted Node crypto oracle; if anything disagrees it
 * throws, and the factory (./index.ts) falls back to Node crypto. This makes a
 * subtly-wrong build safe by construction.
 */
export class WasmComputeAdapter implements ComputeAdapter {
  readonly name = 'wasm';

  private readonly wasm: LoadedWasm;
  private readonly fallback: ComputeAdapter;

  private constructor(wasm: LoadedWasm, fallback: ComputeAdapter) {
    this.wasm = wasm;
    this.fallback = fallback;
  }

  static async create(wasmPath: string, reference: ComputeAdapter): Promise<WasmComputeAdapter> {
    const wasm = await loadWasm(wasmPath);
    const adapter = new WasmComputeAdapter(wasm, reference);
    adapter.selfTest(reference);
    return adapter;
  }

  private selfTest(reference: ComputeAdapter): void {
    const cases: Array<{ key: Buffer; data: Buffer }> = [
      { key: Buffer.alloc(20, 0x0b), data: Buffer.from('Hi There') }, // RFC 4231 TC1
      { key: Buffer.from('secret'), data: Buffer.alloc(0) }, // empty message
      { key: Buffer.alloc(80, 0xaa), data: Buffer.from('long key exercises key hashing') }, // key > 64 bytes
      { key: Buffer.from('k'), data: Buffer.from('The quick brown fox jumps over the lazy dog') },
    ];

    for (const c of cases) {
      const a = this.sha256(c.data);
      const b = reference.sha256(c.data);
      if (!reference.constantTimeEqual(a, b)) {
        throw new Error('WASM sha256 self-test failed');
      }

      const hm = this.hmacSha256(c.key, c.data);
      const hr = reference.hmacSha256(c.key, c.data);
      if (!reference.constantTimeEqual(hm, hr)) {
        throw new Error('WASM hmacSha256 self-test failed');
      }
    }
  }

  private fits(bytes: number): boolean {
    return bytes <= this.wasm.ioSize;
  }

  private callSha256(inPtr: number, inLen: number, outPtr: number): void {
    this.wasm.exports.sha256(inPtr, inLen, outPtr);
  }

  sha256(data: Buffer): Buffer {
    if (!this.fits(data.length + 32)) {
      return this.fallback.sha256(data);
    }
    const { ioBase, memory } = this.wasm;
    memory.set(data, ioBase);
    const out = ioBase + data.length;
    this.callSha256(ioBase, data.length, out);
    return Buffer.from(memory.slice(out, out + 32));
  }

  hmacSha256(key: Buffer, data: Buffer): Buffer {
    if (!this.fits(key.length + data.length + 32)) {
      return this.fallback.hmacSha256(key, data);
    }
    const { ioBase, memory } = this.wasm;
    const keyOff = ioBase;
    const msgOff = keyOff + key.length;
    const outOff = msgOff + data.length;
    memory.set(key, keyOff);
    memory.set(data, msgOff);
    this.wasm.exports.hmac_sha256(keyOff, key.length, msgOff, data.length, outOff);
    return Buffer.from(memory.slice(outOff, outOff + 32));
  }

  constantTimeEqual(a: Buffer, b: Buffer): boolean {
    if (!this.fits(a.length + b.length)) {
      return this.fallback.constantTimeEqual(a, b);
    }
    const { ioBase, memory } = this.wasm;
    memory.set(a, ioBase);
    memory.set(b, ioBase + a.length);
    return this.wasm.exports.const_time_equal(ioBase, a.length, ioBase + a.length, b.length) === 1;
  }
}
