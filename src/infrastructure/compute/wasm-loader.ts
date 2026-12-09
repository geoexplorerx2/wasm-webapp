import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

/** The flat C ABI exported by server-wasm/compute.wasm. */
export type WasmExports = {
  memory: WebAssembly.Memory;
  io_buffer: () => number;
  io_buffer_size: () => number;
  sha256: (inPtr: number, inLen: number, outPtr: number) => number;
  hmac_sha256: (keyPtr: number, keyLen: number, msgPtr: number, msgLen: number, outPtr: number) => number;
  const_time_equal: (aPtr: number, aLen: number, bPtr: number, bLen: number) => number;
};

export type LoadedWasm = {
  exports: WasmExports;
  memory: Uint8Array;
  ioBase: number;
  ioSize: number;
};

/**
 * Load and instantiate the bare wasm32 compute module once. The C++ module
 * exposes a shared I/O buffer (io_buffer/io_buffer_size) that the adapter
 * writes inputs into and reads outputs from.
 */
export async function loadWasm(wasmPath: string): Promise<LoadedWasm> {
  const absolute = resolve(process.cwd(), wasmPath);
  const bytes = await readFile(absolute);
  const { instance } = await WebAssembly.instantiate(bytes);
  const exports = instance.exports as unknown as WasmExports;

  const ioBase = exports.io_buffer();
  const ioSize = exports.io_buffer_size();

  return {
    exports,
    memory: new Uint8Array(exports.memory.buffer),
    ioBase,
    ioSize,
  };
}
