import { isDeepStrictEqual } from 'node:util';
import type { ComputeAdapter, JsonValidationResult } from '../../domain/ports/compute';
import { loadWasm, WasmStatusCode, type LoadedWasm } from './wasm-loader';

/**
 * WASM-backed compute adapter. On construction it self-tests SHA-256,
 * HMAC-SHA256, constant-time verification, JSON validation, and rule
 * evaluation against the trusted Node/TS oracle; if anything disagrees it
 * throws, and ./index.ts falls back to NodeCryptoComputeAdapter.
 *
 * Memory invariants:
 * - Small crypto ops use the zero-alloc 2 MiB `io_buffer` fast-path.
 * - Variable-sized JSON/rule ops use `wasm_alloc`/`wasm_free` via `withBytes`
 *   so every allocation is deterministically freed in a `finally` block.
 * - Inputs exceeding WASM buffer limits or using JS-only rule ops (`regex`)
 *   transparently fall back to `this.fallback`.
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
      { key: Buffer.alloc(20, 0x0b), data: Buffer.from('Hi There') },
      { key: Buffer.from('secret'), data: Buffer.alloc(0) },
      { key: Buffer.alloc(80, 0xaa), data: Buffer.from('long key exercises key hashing') },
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

      if (!this.verifyHmacSha256(c.key, c.data, hr)) {
        throw new Error('WASM verifyHmacSha256 positive self-test failed');
      }
    }

    const validJson = this.validateJsonPayload(Buffer.from('{"ok":true,"n":42}'));
    const invalidJson = this.validateJsonPayload(Buffer.from('{"broken":'));
    if (!validJson.valid || invalidJson.valid) {
      throw new Error(
        `WASM validateJsonPayload self-test failed: validJson=${JSON.stringify(validJson)}, invalidJson=${JSON.stringify(invalidJson)}`,
      );
    }

    const rule = {
      op: 'and',
      operands: [
        { op: 'eq', field: 'type', value: 'order.paid' },
        { op: 'gt', field: 'payloadSizeBytes', value: 10 },
        { op: 'in', field: 'type', value: ['order.paid', 'order.shipped'] },
        { op: 'regex', field: 'type', value: '^order\\.[a-z]+$' },
      ],
    };
    const ctx = { type: 'order.paid', payloadSizeBytes: 64 };
    if (this.evaluateRule(rule, ctx) !== reference.evaluateRule(rule, ctx)) {
      throw new Error('WASM evaluateRule self-test failed');
    }

    const transformRule = {
      op: 'pipeline',
      steps: [
        { op: 'omit', fields: ['secret'] },
        { op: 'rename', mapping: { id: 'orderId' } },
        { op: 'set', values: { processed: true } },
      ],
    };
    const transformInput = { id: 7, secret: 'x', amount: 42 };
    const wasmTx = this.transformPayload(transformRule, transformInput);
    const refTx = reference.transformPayload(transformRule, transformInput);
    if (!isDeepStrictEqual(wasmTx, refTx)) {
      throw new Error('WASM transformPayload self-test failed');
    }
  }

  private fitsIo(bytes: number): boolean {
    return bytes <= this.wasm.ioSize;
  }

  sha256(data: Buffer): Buffer {
    if (!this.fitsIo(data.length + 32)) {
      return this.fallback.sha256(data);
    }
    const mem = this.wasm.mem();
    const { ioBase } = this.wasm;
    mem.set(data, ioBase);
    const out = ioBase + data.length;
    const rc = this.wasm.exports.sha256(ioBase, data.length, out);
    if (rc !== WasmStatusCode.Ok) {
      throw new Error(`WASM sha256 error: ${this.wasm.readLastError().message}`);
    }
    return Buffer.from(mem.slice(out, out + 32));
  }

  hmacSha256(key: Buffer, data: Buffer): Buffer {
    if (!this.fitsIo(key.length + data.length + 32)) {
      return this.fallback.hmacSha256(key, data);
    }
    const mem = this.wasm.mem();
    const { ioBase } = this.wasm;
    const keyOff = ioBase;
    const msgOff = keyOff + key.length;
    const outOff = msgOff + data.length;
    mem.set(key, keyOff);
    mem.set(data, msgOff);
    const rc = this.wasm.exports.hmac_sha256(keyOff, key.length, msgOff, data.length, outOff);
    if (rc !== WasmStatusCode.Ok) {
      throw new Error(`WASM hmacSha256 error: ${this.wasm.readLastError().message}`);
    }
    return Buffer.from(mem.slice(outOff, outOff + 32));
  }

  constantTimeEqual(a: Buffer, b: Buffer): boolean {
    if (!this.fitsIo(a.length + b.length)) {
      return this.fallback.constantTimeEqual(a, b);
    }
    const mem = this.wasm.mem();
    const { ioBase } = this.wasm;
    mem.set(a, ioBase);
    mem.set(b, ioBase + a.length);
    return this.wasm.exports.const_time_equal(ioBase, a.length, ioBase + a.length, b.length) === 1;
  }

  verifyHmacSha256(key: Buffer, data: Buffer, signature: Buffer): boolean {
    if (!this.fitsIo(key.length + data.length + signature.length)) {
      return this.fallback.verifyHmacSha256(key, data, signature);
    }
    const mem = this.wasm.mem();
    const { ioBase } = this.wasm;
    const keyOff = ioBase;
    const msgOff = keyOff + key.length;
    const sigOff = msgOff + data.length;
    mem.set(key, keyOff);
    mem.set(data, msgOff);
    mem.set(signature, sigOff);
    const rc = this.wasm.exports.verify_hmac_sha256(
      keyOff,
      key.length,
      msgOff,
      data.length,
      sigOff,
      signature.length,
    );
    return rc === WasmStatusCode.Ok;
  }

  validateJsonPayload(payload: Buffer, maxBytes = 0): JsonValidationResult {
    try {
      const run = (ptr: number, len: number): JsonValidationResult => {
        const rc = this.wasm.exports.validate_json_payload(ptr, len, maxBytes);
        if (rc === WasmStatusCode.Ok) {
          return { valid: true };
        }
        const detail = this.wasm.readLastError();
        if (rc === WasmStatusCode.OutOfMemory) {
          return this.fallback.validateJsonPayload(payload, maxBytes);
        }
        return {
          valid: false,
          error: detail.message ? `${detail.message} (offset ${detail.offset})` : `Validation error (${rc})`,
        };
      };

      if (this.fitsIo(payload.length)) {
        const mem = this.wasm.mem();
        mem.set(payload, this.wasm.ioBase);
        return run(this.wasm.ioBase, payload.length);
      }
      return this.wasm.withBytes(payload, run);
    } catch {
      return this.fallback.validateJsonPayload(payload, maxBytes);
    }
  }

  evaluateRule(expression: unknown, context: Record<string, unknown>): boolean {
    if (!expression || typeof expression !== 'object') return false;

    const ruleBytes = Buffer.from(JSON.stringify(expression), 'utf8');
    const ctxBytes = Buffer.from(JSON.stringify(context), 'utf8');

    try {
      return this.wasm.withBytes(ruleBytes, (rulePtr, ruleLen) =>
        this.wasm.withBytes(ctxBytes, (ctxPtr, ctxLen) =>
          this.wasm.withAlloc(1, (outPtr) => {
            const rc = this.wasm.exports.evaluate_rule_json(rulePtr, ruleLen, ctxPtr, ctxLen, outPtr);
            if (rc === WasmStatusCode.Ok) {
              return this.wasm.mem()[outPtr] === 1;
            }
            // Unsupported ops (e.g. complex regex) or scratch OOM fall back cleanly to TS.
            if (rc === WasmStatusCode.InvalidRule || rc === WasmStatusCode.OutOfMemory) {
              return this.fallback.evaluateRule(expression, context);
            }
            return false;
          }),
        ),
      );
    } catch {
      return this.fallback.evaluateRule(expression, context);
    }
  }

  transformPayload(expression: unknown, payload: unknown): unknown {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return payload;
    }
    if (!expression || typeof expression !== 'object') {
      return payload;
    }

    const ruleBytes = Buffer.from(JSON.stringify(expression), 'utf8');
    const payloadBytes = Buffer.from(JSON.stringify(payload), 'utf8');
    const outMax = Math.max(4096, payloadBytes.length * 2 + ruleBytes.length);

    try {
      return this.wasm.withBytes(ruleBytes, (rulePtr, ruleLen) =>
        this.wasm.withBytes(payloadBytes, (payloadPtr, payloadLen) =>
          this.wasm.withAlloc(outMax, (outPtr) =>
            this.wasm.withAlloc(4, (outLenPtr) => {
              const rc = this.wasm.exports.transform_payload_json(
                rulePtr,
                ruleLen,
                payloadPtr,
                payloadLen,
                outPtr,
                outMax,
                outLenPtr,
              );
              if (rc === WasmStatusCode.Ok) {
                const mem = this.wasm.mem();
                const view = new DataView(mem.buffer, mem.byteOffset + outLenPtr, 4);
                const written = view.getUint32(0, true);
                const jsonStr = Buffer.from(mem.subarray(outPtr, outPtr + written)).toString('utf8');
                return JSON.parse(jsonStr) as unknown;
              }
              if (
                rc === WasmStatusCode.InvalidRule ||
                rc === WasmStatusCode.OutOfMemory ||
                rc === WasmStatusCode.BufferTooSmall
              ) {
                return this.fallback.transformPayload(expression, payload);
              }
              return payload;
            }),
          ),
        ),
      );
    } catch {
      return this.fallback.transformPayload(expression, payload);
    }
  }

  addScaled(a: number, b: number, scale: number): number {
    return this.wasm.exports.add_scaled(Math.trunc(a), Math.trunc(b), Math.trunc(scale));
  }

  fibonacci(n: number): number {
    return this.wasm.exports.fibonacci(Math.trunc(n));
  }
}
