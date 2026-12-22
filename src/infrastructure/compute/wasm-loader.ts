import { createHash, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

/** Mirrors wasm_compute::StatusCode in cpp/include/types.hpp. */
export enum WasmStatusCode {
  Ok = 0,
  InvalidArgument = 1,
  BufferTooSmall = 2,
  OutOfMemory = 3,
  SignatureMismatch = 4,
  MalformedJson = 5,
  MaxDepthExceeded = 6,
  InvalidRule = 7,
  ValidationFailed = 8,
}

/** The flat C ABI exported by server-wasm/compute.wasm. */
export type WasmExports = {
  memory: WebAssembly.Memory;
  io_buffer: () => number;
  io_buffer_size: () => number;
  wasm_alloc: (size: number) => number;
  wasm_free: (ptr: number) => number;
  last_error_code: () => number;
  last_error_offset: () => number;
  last_error_message: () => number;
  last_error_message_len: () => number;
  sha256: (inPtr: number, inLen: number, outPtr: number) => number;
  hmac_sha256: (keyPtr: number, keyLen: number, msgPtr: number, msgLen: number, outPtr: number) => number;
  verify_hmac_sha256: (
    keyPtr: number,
    keyLen: number,
    msgPtr: number,
    msgLen: number,
    sigPtr: number,
    sigLen: number,
  ) => number;
  const_time_equal: (aPtr: number, aLen: number, bPtr: number, bLen: number) => number;
  validate_json_payload: (payloadPtr: number, payloadLen: number, maxBytes: number) => number;
  evaluate_rule_json: (
    rulePtr: number,
    ruleLen: number,
    ctxPtr: number,
    ctxLen: number,
    outMatchedPtr: number,
  ) => number;
  transform_payload_json: (
    rulePtr: number,
    ruleLen: number,
    payloadPtr: number,
    payloadLen: number,
    outPtr: number,
    outMaxLen: number,
    outLenPtr: number,
  ) => number;
  add_scaled: (a: number, b: number, scale: number) => number;
  fibonacci: (n: number) => number;
};

export type WasmErrorDetail = {
  code: WasmStatusCode;
  offset: number;
  message: string;
};

export class LoadedWasm {
  readonly exports: WasmExports;
  readonly ioBase: number;
  readonly ioSize: number;
  private view: Uint8Array;

  constructor(exports: WasmExports) {
    this.exports = exports;
    this.ioBase = exports.io_buffer();
    this.ioSize = exports.io_buffer_size();
    this.view = new Uint8Array(exports.memory.buffer);
  }

  /** Always returns a valid view over linear memory (re-acquires if buffer resized). */
  mem(): Uint8Array {
    if (this.view.buffer !== this.exports.memory.buffer) {
      this.view = new Uint8Array(this.exports.memory.buffer);
    }
    return this.view;
  }

  /** Allocate `size` bytes on the C++ HeapAllocator, run `fn`, and always free. */
  withAlloc<T>(size: number, fn: (ptr: number) => T): T {
    const allocSize = Math.max(1, size);
    const ptr = this.exports.wasm_alloc(allocSize);
    if (ptr === 0) {
      throw new Error(`WASM heap allocation failed for ${allocSize} bytes`);
    }
    try {
      return fn(ptr);
    } finally {
      this.exports.wasm_free(ptr);
    }
  }

  /** Copy `bytes` into an allocated WASM buffer, run `fn`, and always free. */
  withBytes<T>(bytes: Uint8Array, fn: (ptr: number, len: number) => T): T {
    return this.withAlloc(bytes.length, (ptr) => {
      if (bytes.length > 0) {
        this.mem().set(bytes, ptr);
      }
      return fn(ptr, bytes.length);
    });
  }

  /** Read structured error details set by the last C++ class invocation. */
  readLastError(): WasmErrorDetail {
    const code = this.exports.last_error_code() as WasmStatusCode;
    const offset = this.exports.last_error_offset();
    const msgPtr = this.exports.last_error_message();
    const msgLen = this.exports.last_error_message_len();
    const bytes = this.mem().subarray(msgPtr, msgPtr + msgLen);
    return {
      code,
      offset,
      message: Buffer.from(bytes).toString('utf8'),
    };
  }
}

async function verifyWasmChecksum(absolutePath: string, bytes: Buffer): Promise<void> {
  let expected = process.env.WASM_COMPUTE_SHA256?.trim().toLowerCase() ?? '';
  if (!expected) {
    try {
      const raw = await readFile(/*turbopackIgnore: true*/ `${absolutePath}.sha256`, 'utf8');
      expected = raw.trim().split(/\s+/)[0]?.toLowerCase() ?? '';
    } catch {
      // No sidecar checksum file present; rely on WasmComputeAdapter.selfTest.
      return;
    }
  }
  if (!/^[0-9a-f]{64}$/.test(expected)) {
    throw new Error(`Invalid WASM SHA-256 checksum format for ${absolutePath}`);
  }
  const actual = createHash('sha256').update(bytes).digest('hex');
  if (!timingSafeEqual(Buffer.from(actual, 'hex'), Buffer.from(expected, 'hex'))) {
    throw new Error(`WASM SHA-256 checksum mismatch for ${absolutePath}: expected ${expected}, got ${actual}`);
  }
}

/**
 * Load and instantiate the bare wasm32 compute module once.
 * Uses process.cwd() so path resolution works across Next.js/tsx workers.
 * Verifies SHA-256 checksum against WASM_COMPUTE_SHA256 or `<wasmPath>.sha256` when present.
 */
export async function loadWasm(wasmPath: string): Promise<LoadedWasm> {
  const absolute = path.resolve(/*turbopackIgnore: true*/ process.cwd(), wasmPath);
  const bytes = await readFile(/*turbopackIgnore: true*/ absolute);
  await verifyWasmChecksum(absolute, bytes);
  const { instance } = await WebAssembly.instantiate(new Uint8Array(bytes));
  const exports = instance.exports as unknown as WasmExports;
  return new LoadedWasm(exports);
}
