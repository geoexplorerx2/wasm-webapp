/**
 * ============================================================================
 * app/api/compute/route.ts — a Next.js "Route Handler" that runs C++ in the
 * backend.
 * ============================================================================
 *
 * WHAT THIS FILE IS
 * -----------------
 * In Next.js, a file placed at `app/api/compute/route.ts` automatically
 * becomes an HTTP endpoint at the URL path  `/api/compute`.
 *
 *   app/api/compute/route.ts   →   http://localhost:3000/api/compute
 *   └─ the folder path        └─ maps 1:1 to the URL path
 *
 * A Route Handler exports functions named after HTTP methods (GET, POST,
 * PUT, …). We only export `GET`, so this endpoint answers GET requests.
 *
 *
 * THE BIG PICTURE (the request round-trip)
 * ----------------------------------------
 *  1. A browser hits `/api/compute?a=2&b=3&scale=10`.
 *  2. Next.js calls our exported `GET(request)` function.
 *  3. We read the compiled C++ file (`server-wasm/compute.wasm`) from disk.
 *  4. Node's built-in `WebAssembly` engine compiles those bytes into an
 *     in-memory `instance` — this is the "virtual machine" running our C++.
 *  5. We call the C++ function `add_scaled` through `instance.exports`.
 *  6. The number it returns is sent back to the browser as JSON.
 *
 * Notice there is NO JavaScript "glue" file here (unlike the browser demo in
 * `app/page.tsx`, which loads Emscripten's generated `compute.js`). This file
 * talks to the raw `.wasm` bytes directly.
 */

/* ==========================================================================
 * BLOCK 1 — IMPORTS
 * ==========================================================================
 *
 * `node:` — the `node:` prefix means "Node.js's BUILT-IN module", NOT a
 * package from `node_modules`. Node ships with `fs`, `path`, `http`, etc.
 * The prefix is optional but recommended so it's obvious at a glance that
 * this never comes from npm.
 */

// `fs`   = the "file system" module. We want its `readFile` function.
// `fs/promises` = the Promise-based version. Without `/promises` you'd get
//   the old callback style:  readFile(path, (err, data) => {...})
//   The `/promises` variant returns a Promise, which fits `await` cleanly.
import { readFile } from "node:fs/promises";

// `path` = helpers for building file paths. We use `path.join`, which joins
//   folder names with the correct separator for the OS:
//     Windows:  "server-wasm\compute.wasm"
//     macOS/Linux: "server-wasm/compute.wasm"
//   Hard-coding slashes breaks on Windows, so we let `path` do it.
import path from "node:path";

/* ==========================================================================
 * BLOCK 2 — RUNTIME (why we do NOT set one here)
 * ==========================================================================
 *
 * Next.js can run server code on two different "runtimes":
 *
 *   • "nodejs"  — the full Node.js runtime. Has `fs`, `process`, etc.
 *   • "edge"    — a lightweight runtime (used for middleware / CDN edges)
 *                 that deliberately has NO filesystem access.
 *
 * We need `fs.readFile` to load the `.wasm`, which only exists on the
 * Node.js runtime. Route Handlers (and all App Router code) already DEFAULT
 * to Node, so in most projects you could be explicit with:
 *
 *     export const runtime = "nodejs";
 *
 * BUT this project's `next.config.ts` sets `cacheComponents: true`, and the
 * Next.js 16 docs state that Cache Components does NOT support the `runtime`
 * route segment config — any `runtime` export (even `runtime = "nodejs"`)
 * must be removed. So we simply omit it and rely on the Node.js default.
 */

/* ==========================================================================
 * BLOCK 3 — A TYPE DESCRIBING WHAT THE WASM MODULE EXPORTS
 * ==========================================================================
 *
 * When we compile our C++ (cpp/compute_raw.cpp) with `--export=...`, the
 * resulting `.wasm` module exposes symbols that JavaScript can reach via
 * `instance.exports`. TypeScript doesn't know what those symbols are, so we
 * declare the shape ourselves with a `type`.
 *
 * THE KEY CONCEPT — type mapping between C++ and JavaScript:
 *
 *   WebAssembly only has a handful of primitive types: i32, i64, f32, f64.
 *   C++ `int`  → wasm `i32` → JavaScript `number`
 *   C++ `float` → wasm `f32` → JavaScript `number`
 *
 * So a C++ function `int add_scaled(int, int, int)` becomes, from
 * JavaScript's point of view, simply:
 *
 *     (a: number, b: number, scale: number) => number
 *
 * `number` is JavaScript's ONLY number type (no separate int/float), so all
 * the small integer types collapse into `number` here.
 */
type ComputeExports = {
  // A FUNCTION export. `add_scaled` is the `extern "C"` function we wrote.
  // It takes 3 numbers and returns 1 number.
  add_scaled: (a: number, b: number, scale: number) => number;

  // Another FUNCTION export (`fibonacci` from the same .cpp file).
  fibonacci: (n: number) => number;
};

/* ==========================================================================
 * BLOCK 4 — THE SINGLETON (load the WASM once, reuse it forever)
 * ==========================================================================
 *
 * WHY THIS EXISTS
 * ---------------
 * Compiling WASM is "expensive" relative to answering a request:
 *
 *   - `readFile` reads bytes from disk,
 *   - `WebAssembly.instantiate` parses + validates + compiles them,
 *   - it's all async.
 *
 * If we did this on EVERY request, we'd waste time re-reading and
 * re-compiling the same bytes a thousand times. Instead we do it ONCE and
 * remember the result for all future requests — a classic "singleton"
 * (one shared instance) pattern.
 *
 * WHY WE CACHE THE *PROMISE* AND NOT THE RESOLVED INSTANCE
 * -------------------------------------------------------
 * `instancePromise` is typed `Promise<WebAssembly.Instance> | null`.
 *
 *   - `null`                  = "not started yet"
 *   - `Promise<...Instance>`  = "loading (or already loaded)"
 *
 * We store the promise itself, not the final instance, for a subtle but
 * important reason: if two requests arrive at the same time and both see
 * `null`, they should BOTH await the SAME promise instead of each starting
 * their own `readFile` + `instantiate`. Storing the promise guarantees that
 * the heavy work runs exactly once, no matter how many requests race in.
 *
 * `let` (not `const`) because we assign to it inside `getInstance` below.
 */
let instancePromise: Promise<WebAssembly.Instance> | null = null;

/* ==========================================================================
 * BLOCK 5 — getInstance(): the lazy loader
 * ==========================================================================
 *
 * This function returns the shared WASM instance, creating it on the first
 * call and returning the cached one on every later call.
 */
function getInstance(): Promise<WebAssembly.Instance> {
  // Guard: only do the heavy work if we haven't already started it.
  if (!instancePromise) {
    // `process.cwd()` = "current working directory" = the project ROOT
    //   (where package.json lives). This gives us a stable absolute path
    //   regardless of which folder the server process was started from.
    // `path.join(...)` glues the pieces together with the right separator:
    //   <project-root>/server-wasm/compute.wasm
    const wasmPath = path.join(process.cwd(), "server-wasm", "compute.wasm");

    // Step 1 — `readFile(wasmPath)` reads the file's raw bytes and returns a
    //   Promise that resolves to a Node `Buffer`.
    //   A `Buffer` is just an array of bytes (a `Uint8Array` subclass) — and
    //   WebAssembly accepts exactly that ("BufferSource") as its input.
    //
    // Step 2 — `.then((bytes) => ...)` receives those bytes.
    //
    // Step 3 — `WebAssembly.instantiate(bytes)` hands the bytes to the WASM
    //   engine. It returns a Promise that resolves to an object with TWO
    //   fields:
    //       { module, instance }
    //     • `module`    = the compiled, reusable code (static).
    //     • `instance`  = a running copy of it — THIS is what we call into
    //       via `instance.exports`.
    //
    //   We only need `instance`, so we DESTRUCTURE it out:
    //       .then(({ instance }) => instance)
    //   which is shorthand for:
    //       .then((result) => result.instance)
    //
    // We assign this whole chain to `instancePromise`, so the next caller
    // reuses it instead of starting over.
    instancePromise = readFile(wasmPath).then((bytes) =>
      WebAssembly.instantiate(bytes).then(({ instance }) => instance),
    );
  }

  // Return the promise (fresh on first call, cached on all later calls).
  return instancePromise;
}

/* ==========================================================================
 * BLOCK 6 — THE HTTP HANDLER (what runs on every request)
 * ==========================================================================
 *
 * `export async function GET(request)` — Next.js calls this for every GET
 * request to `/api/compute`. The Web-standard `Request` object (same type
 * the browser's `fetch` uses) is passed in; we return a `Response`.
 *
 * `async` because we `await` the WASM instance inside.
 */
export async function GET(request: Request) {
  // ------------------------------------------------------------------
  // 6a — PARSE THE URL AND QUERY STRING
  // ------------------------------------------------------------------
  // `request.url` is the FULL URL, e.g.:
  //   "http://localhost:3000/api/compute?a=2&b=3&scale=10&op=fib"
  //
  // `new URL(...)` parses it into an object that understands query strings.
  // We DESTRUCTURE `searchParams` out of it — that's the part after the `?`.
  const { searchParams } = new URL(request.url);

  // `searchParams.get("op")` returns the value of `?op=...`, or `null` if
  // it wasn't provided. `?? "add"` is the "nullish coalescing" operator:
  //   → use "add" ONLY when the left side is null/undefined.
  // So a plain request with no `op` parameter defaults to the "add" path.
  const op = searchParams.get("op") ?? "add";

  try {
    // ------------------------------------------------------------------
    // 6b — GET THE WASM INSTANCE
    // ------------------------------------------------------------------
    // `await` the singleton from Block 5. First request: compiles it.
    // Later requests: gets the already-compiled instance instantly.
    const instance = await getInstance();

    // `instance.exports` is a map of everything the .wasm exposes
    // (our functions + a few internal items like `memory`). TypeScript types
    // it as a generic bag, so we CAST it to our `ComputeExports` type from
    // Block 3 to get type-safe autocomplete on `add_scaled` / `fibonacci`.
    //   `as unknown as` = "trust me, treat this as that shape" (double cast
    //   needed because TypeScript won't let an unrelated type cast directly).
    const wasm = instance.exports as unknown as ComputeExports;

    // ------------------------------------------------------------------
    // 6c — DISPATCH ON THE `op` PARAMETER
    // ------------------------------------------------------------------
    if (op === "fib") {
      // `searchParams.get("n")` → the `?n=...` value (or null).
      // `Number(...)` converts the string "10" into the number 10.
      // `?? "0"` supplies a default string when the param is missing.
      const n = Number(searchParams.get("n") ?? "0");

      // CALL THE C++ FUNCTION. `wasm.fibonacci(n)` jumps into the compiled
      // wasm32 code and returns the answer synchronously (from JS's view).
      //
      // `Response.json({...})` = build an HTTP response with:
      //   • body = the JSON string, e.g. {"op":"fib","n":10,"result":55}
      //   • Content-Type: application/json header (set automatically)
      const result = wasm.fibonacci(n);
      return Response.json({ op, n, result });
    }

    // Default ("add") path: read a, b, scale from the query string.
    // Each follows the same `Number(searchParams.get(...) ?? default)` idiom.
    const a = Number(searchParams.get("a") ?? "0");
    const b = Number(searchParams.get("b") ?? "0");
    const scale = Number(searchParams.get("scale") ?? "1");

    // Call the C++ `add_scaled(a, b, scale)` = (a + b) * scale.
    const result = wasm.add_scaled(a, b, scale);
    return Response.json({ op, a, b, scale, result });
  } catch (err) {
    // ------------------------------------------------------------------
    // 6d — ERROR HANDLING
    // ------------------------------------------------------------------
    // If `readFile` can't find the file (e.g. the user never ran
    // `npm run build:wasm`), or instantiation fails, we land here and
    // return a JSON error with HTTP status 500 instead of crashing.
    //
    // `err instanceof Error` — Node/JS errors are `Error` objects; checking
    //   this safely extracts a message. If it's somehow NOT an Error (could
    //   be a thrown string), `String(err)` still turns it into text.
    return Response.json(
      {
        error: "WASM not ready — did you run `npm run build:wasm`?",
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 500 }, // 500 = "Internal Server Error"
    );
  }
}
