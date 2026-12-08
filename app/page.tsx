"use client";

import { Suspense, use, useCallback, useEffect, useRef, useState } from "react";
import { browser } from "react-dom";

/**
 * ============================================================================
 * WHY THIS FILE WAS RESTRUCTURED (the hydration error, explained)
 * ============================================================================
 *
 * This page calls WebAssembly that can ONLY run in the browser:
 *
 *   - it dynamically imports `/wasm/compute.js` (a browser asset), and
 *   - it uses `import.meta.url` / browser APIs that don't exist in Node.
 *
 * The old version was a single Client Component that started with
 * `loading = true`, showed a spinner, then flipped `loading` to `false` inside
 * a `useEffect` once the WASM loaded. The problem:
 *
 *   1. The SERVER renders this component first (SSR). `useEffect` does NOT
 *      run on the server, so the server HTML was frozen in one state.
 *   2. The BROWSER then "hydrates" — React re-runs the component and attaches
 *      event handlers. If what it computes differs from the server's HTML,
 *      you get a "hydration mismatch" error (the `disabled`/text mismatch).
 *
 * The fundamental issue: this UI depends on browser-only state, so the server
 * simply cannot produce the same HTML the client will. The fix is to tell
 * React "this subtree is browser-only — don't try to render it on the server."
 *
 * That's what `use(browser())` does. See the `WasmDemo` component below.
 */

/* ==========================================================================
 * TYPES — the shapes of the objects Emscripten hands to JavaScript
 * ========================================================================== */

type Counter = {
  increment: (by?: number) => void;
  decrement: (by?: number) => void;
  reset: (to?: number) => void;
  getValue: () => number;
  delete: () => void;
};

// The shape of the `Module` object returned by `await createModule()`.
type ComputeModule = {
  // A free function: `mod.add_scaled(2, 3, 10)`.
  add_scaled: (a: number, b: number, scale: number) => number;

  // A CONSTRUCT SIGNATURE — this types `Counter` as a class constructor,
  // not an instance. It reads:
  //
  //   new (start?: number) => Counter
  //   └─┬─┘ └─────┬─────┘    └──┬───┘
  //     │         │             └─ returns a `Counter` instance
  //     │         └─ parameter list: `start` is optional (`?`) and a `number`
  //     └─ must be called with the `new` keyword
  //
  // So usage is: `const c = new mod.Counter(42);`
  // (The optional `start?` mirrors the C++ default arg `Counter(int start = 0)`.)
  Counter: new (start?: number) => Counter;
};

/* ==========================================================================
 * WasmDemo — the browser-only interactive UI
 * ==========================================================================
 *
 * `use(browser())` is the key line:
 *
 *   - On the SERVER: this call SUSPENDS. React abandons rendering this
 *     component and shows the `<Suspense>` fallback (the "Loading…" text in
 *     `Home` below) instead. No WASM code runs on the server at all.
 *   - On the CLIENT: it resolves immediately, so `WasmDemo` renders normally.
 *
 * Because the server never renders this component, there is NO server HTML to
 * mismatch against — the hydration error is eliminated by design. The
 * `loading` state below is now purely a client-side concern (it only ever
 * runs in the browser), so it can safely flip true → false in the effect.
 */
function WasmDemo() {
  use(browser());

  const [a, setA] = useState(2);
  const [b, setB] = useState(3);
  const [scale, setScale] = useState(10);
  const [result, setResult] = useState<number | null>(null);
  const [count, setCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // useRef holds a value in a mutable `{ current }` box that SURVIVES
  // re-renders, but — unlike useState — writing to `.current` does NOT
  // re-render the component. That's exactly what we want for the WASM module:
  //
  //   - It's loaded ONCE, asynchronously (in useEffect below).
  //   - Event handlers (the buttons) need to reach it again later.
  //   - Loading/storing it must not cause a re-render.
  //
  // `<ComputeModule | null>` = ".current is a loaded module, or null
  // before it's ready". `(null)` is the starting value (not loaded yet).
  const moduleRef = useRef<ComputeModule | null>(null);
  // Same idea, but for the Counter object (a single shared instance).
  const counterRef = useRef<Counter | null>(null);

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

        moduleRef.current = mod;   // STORE the loaded module into the ref so
                                   // the buttons can use it later.
        const counter = new mod.Counter(0);
        counterRef.current = counter;

        setCount(counter.getValue());
        setResult(mod.add_scaled(a, b, scale));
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
      counterRef.current?.delete();
      counterRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const compute = useCallback(() => {
    const mod = moduleRef.current; // READ the module back out of the ref.
    if (!mod) return;              // Guard: if not loaded yet, do nothing.
    setError(null);
    setResult(mod.add_scaled(a, b, scale));
  }, [a, b, scale]);

  const increment = useCallback(() => {
    counterRef.current?.increment(1);
    setCount(counterRef.current?.getValue() ?? null);
  }, []);

  const decrement = useCallback(() => {
    counterRef.current?.decrement(1);
    setCount(counterRef.current?.getValue() ?? null);
  }, []);

  const reset = useCallback(() => {
    counterRef.current?.reset(0);
    setCount(counterRef.current?.getValue() ?? null);
  }, []);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 px-6 font-sans dark:bg-black">
      <main className="flex w-full max-w-xl flex-col gap-8 rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm dark:border-white/10 dark:bg-zinc-950">
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold tracking-tight text-black dark:text-white">
            WebAssembly demo
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            C++ functions and classes compiled from{" "}
            <code className="rounded bg-black/[.06] px-1.5 py-0.5 font-mono text-[0.85em] dark:bg-white/[.08]">
              cpp/compute.cpp
            </code>{" "}
            with Emscripten (embind).
          </p>
        </div>

        {error && (
          <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-950/40 dark:text-red-400">
            Failed to load WASM: {error}
          </div>
        )}

        <section className="flex flex-col gap-4">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
            Free function
          </h2>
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
          <div className="flex items-center gap-4">
            <button
              onClick={compute}
              disabled={loading || !!error}
              className="h-12 flex-1 rounded-full bg-foreground px-5 font-medium text-background transition-colors hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {loading ? "Loading WASM…" : "Compute"}
            </button>
            <p className="text-2xl font-semibold tabular-nums text-black dark:text-white">
              {result ?? "—"}
            </p>
          </div>
        </section>

        <section className="flex flex-col gap-4 border-t border-zinc-200 pt-6 dark:border-white/10">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
            Class (Counter)
          </h2>
          <p className="text-4xl font-semibold tabular-nums text-black dark:text-white">
            {count ?? "—"}
          </p>
          <div className="flex gap-3">
            <button
              onClick={decrement}
              disabled={loading || !!error}
              className="h-12 flex-1 rounded-full border border-solid border-black/[.08] font-medium transition-colors hover:border-transparent hover:bg-black/[.06] disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/[.145] dark:hover:bg-white/[.08]"
            >
              −1
            </button>
            <button
              onClick={reset}
              disabled={loading || !!error}
              className="h-12 flex-1 rounded-full border border-solid border-black/[.08] font-medium transition-colors hover:border-transparent hover:bg-black/[.06] disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/[.145] dark:hover:bg-white/[.08]"
            >
              Reset
            </button>
            <button
              onClick={increment}
              disabled={loading || !!error}
              className="h-12 flex-1 rounded-full bg-foreground font-medium text-background transition-colors hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
            >
              +1
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}

/* ==========================================================================
 * LoadingFallback — the SERVER-rendered placeholder
 * ==========================================================================
 *
 * This is what the server sends in the HTML (and what the browser paints
 * before React hydrates). Because `WasmDemo` suspends on the server via
 * `use(browser())`, React renders THIS instead of the interactive UI.
 * It's plain, static content — no client-only state — so it can never cause
 * a hydration mismatch.
 */
function LoadingFallback() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 px-6 font-sans dark:bg-black">
      <main className="flex w-full max-w-xl rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm dark:border-white/10 dark:bg-zinc-950">
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Loading WebAssembly…
        </p>
      </main>
    </div>
  );
}

/* ==========================================================================
 * Home — the page component that ties it together
 * ==========================================================================
 *
 * `<Suspense fallback={...}>` is the boundary. While its child (`WasmDemo`)
 * is suspended (on the server) it renders the `fallback`. On the client,
 * `use(browser())` resolves, so `WasmDemo` renders in place of the fallback.
 */
export default function Home() {
  return (
    <Suspense fallback={<LoadingFallback />}>
      <WasmDemo />
    </Suspense>
  );
}
