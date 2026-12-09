import type { ComputeAdapter } from '../../domain/ports/compute';
import { NodeCryptoComputeAdapter } from './node-compute-adapter';
import { WasmComputeAdapter } from './wasm-compute-adapter';

/**
 * Compute adapter factory. Tries the WASM backend first (validating it against
 * the Node crypto oracle); if the module is missing or fails its self-test, it
 * transparently falls back to Node crypto so the platform never breaks.
 */
export async function createComputeAdapter(wasmPath: string | null): Promise<ComputeAdapter> {
  const fallback = new NodeCryptoComputeAdapter();
  if (!wasmPath) return fallback;

  try {
    return await WasmComputeAdapter.create(wasmPath, fallback);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn('[compute] WASM adapter unavailable, falling back to node-crypto:', err);
    return fallback;
  }
}
