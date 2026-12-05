"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type ComputeModule = {
  _add_scaled: (a: number, b: number, scale: number) => number;
  _malloc: (size: number) => number;
  _free: (ptr: number) => void;
};

export default function Home() {
  const [a, setA] = useState(2);
  const [b, setB] = useState(3);
  const [scale, setScale] = useState(10);
  const [result, setResult] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const moduleRef = useRef<ComputeModule | null>(null);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        // webpackIgnore tells the bundler to leave this as a native browser
        // import of the public asset (the wasm is then fetched relative to
        // /wasm/compute.js via import.meta.url). The `as string` cast keeps
        // TypeScript from trying to resolve the specifier.
        const { default: createModule } = await import(
          /* webpackIgnore: true */ "/wasm/compute.js" as string
        );
        const mod = (await createModule()) as ComputeModule;
        if (cancelled) return;
        moduleRef.current = mod;
        setResult(mod._add_scaled(a, b, scale));
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : String(e));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const compute = useCallback(() => {
    const mod = moduleRef.current;
    if (!mod) return;
    setError(null);
    setResult(mod._add_scaled(a, b, scale));
  }, [a, b, scale]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 px-6 font-sans dark:bg-black">
      <main className="flex w-full max-w-xl flex-col gap-8 rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm dark:border-white/10 dark:bg-zinc-950">
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold tracking-tight text-black dark:text-white">
            WebAssembly demo
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Calls <code className="rounded bg-black/[.06] px-1.5 py-0.5 font-mono text-[0.85em] dark:bg-white/[.08]">add_scaled(a, b, scale) = (a + b) × scale</code>{" "}
            compiled from <code className="rounded bg-black/[.06] px-1.5 py-0.5 font-mono text-[0.85em] dark:bg-white/[.08]">cpp/compute.cpp</code>.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-4">
          {[
            { label: "a", value: a, set: setA },
            { label: "b", value: b, set: setB },
            { label: "scale", value: scale, set: setScale },
          ].map(({ label, value, set }) => (
            <label key={label} className="flex flex-col gap-1.5">
              <span className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                {label}
              </span>
              <input
                type="number"
                value={value}
                onChange={(e) => set(Number(e.target.value))}
                className="h-12 rounded-lg border border-zinc-300 bg-white px-3 text-lg tabular-nums text-black outline-none focus:border-foreground focus:ring-2 focus:ring-zinc-300 dark:border-white/15 dark:bg-black dark:text-white dark:focus:ring-white/20"
              />
            </label>
          ))}
        </div>

        <button
          onClick={compute}
          disabled={loading || !!error}
          className="h-12 rounded-full bg-foreground px-5 font-medium text-background transition-colors hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {loading ? "Loading WASM…" : "Compute"}
        </button>

        <div className="rounded-lg border border-dashed border-zinc-300 p-4 text-center dark:border-white/15">
          {error ? (
            <p className="text-sm text-red-600 dark:text-red-400">
              Failed to load WASM: {error}
            </p>
          ) : (
            <p className="text-3xl font-semibold tabular-nums text-black dark:text-white">
              {result ?? "—"}
            </p>
          )}
        </div>
      </main>
    </div>
  );
}
