# wasm-webapp

A [Next.js](https://nextjs.org) app that calls C++ functions compiled to **WebAssembly** — from both the browser and the Node.js server.

The `cpp/compute.cpp` file is compiled with Emscripten into an ES module that is served from `public/wasm/` and loaded dynamically by the app. A second, dependency-free source file, `cpp/compute_raw.cpp`, is compiled to bare **wasm32** and loaded by a Next.js **Route Handler** on the Node.js runtime — no Emscripten glue required.

## Prerequisites

| Tool | Version | Why |
|------|---------|-----|
| [Node.js](https://nodejs.org) | 18+ (tested with 22) | Runs Next.js and npm |
| npm | comes with Node | Package manager |
| [Git](https://git-scm.com) | any | Cloning the repo |
| Git for Windows | any | **Windows only** — the wasm build uses `bash` |
| [Emscripten SDK](https://emscripten.org) (`emsdk`) | latest | Compiles C++ to WebAssembly |

> **Windows users:** the `.npmrc` configures npm to run scripts through Git Bash
> (`C:\Program Files\Git\bin\bash.exe`). Make sure Git for Windows is installed at
> that default location. If it's elsewhere, update `.npmrc`.

## 1. Clone the repository

```bash
git clone <repo-url>
cd wasm-webapp
```

Replace `<repo-url>` with the project's HTTPS or SSH URL.

## 2. Install dependencies

```bash
npm install
```

## 3. Set up Emscripten

The `build:wasm` script needs `em++`. Install `emsdk` and activate the toolchain:

```bash
# Clone into your home directory (the build script looks for ~/emsdk by default)
git clone https://github.com/emscripten-core/emsdk.git ~/emsdk
cd ~/emsdk
./emsdk install latest
./emsdk activate latest
```

The build script sources `~/emsdk/emsdk_env.sh` automatically, so no need to add
anything to your shell profile.

> If you installed `emsdk` somewhere else, tell the build where to find it:
>
> ```bash
> # Git Bash / Linux / macOS
> EMSDK=/path/to/emsdk npm run build:wasm
>
> # Windows (PowerShell)
> $env:EMSDK = "C:\path\to\emsdk"; npm run build:wasm
> ```

## 4. Build the WebAssembly module

```bash
npm run build:wasm
```

This compiles both targets and outputs:

- `public/wasm/compute.js` + `public/wasm/compute.wasm` — the browser module (Emscripten + embind)
- `server-wasm/compute.wasm` — the server module (bare wasm32, no glue)

> Re-run this step every time you change `cpp/compute.cpp` or `cpp/compute_raw.cpp`.

## 5. Run the development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). You should see three inputs
(`a`, `b`, `scale`) and a result equal to `(a + b) × scale`.

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start the development server |
| `npm run build` | Build the production Next.js app |
| `npm run start` | Serve the production build (run `npm run build` first) |
| `npm run lint` | Run ESLint |
| `npm run build:wasm` | Compile `cpp/compute.cpp` to WebAssembly |

## Project structure

```
wasm-webapp/
├── app/
│   ├── page.tsx              # Browser demo (loads /wasm/compute.js)
│   └── api/compute/route.ts  # Server demo (loads server-wasm/compute.wasm)
├── cpp/
│   ├── compute.cpp           # Emscripten/embind source (browser)
│   └── compute_raw.cpp       # Bare wasm32 source (server, no glue)
├── public/wasm/              # Generated browser wasm (served at /wasm/)
├── server-wasm/              # Generated server wasm (read from disk by Node)
├── scripts/
│   └── build-wasm.sh         # Build script (both targets)
├── .npmrc                    # Uses Git Bash for npm scripts (Windows)
├── package.json
└── tsconfig.json
```

## Adding more C++ functions and classes

Bindings to JavaScript are declared with **embind** in `cpp/compute.cpp` (see the
`EMSCRIPTEN_BINDINGS(compute) { ... }` block).

1. Add the function or class to `cpp/compute.cpp`.
2. Register it in `EMSCRIPTEN_BINDINGS(compute)`:

   ```cpp
   // a free function
   emscripten::function("foo", &foo);

   // a class with a constructor and methods
   emscripten::class_<Bar>("Bar")
       .constructor<int>()
       .function("method", &Bar::method);
   ```

3. Run `npm run build:wasm`.
4. Call it from the app (no `_` prefix):

   ```ts
   mod.foo(...);
   const bar = new mod.Bar(42);
   bar.method();
   bar.delete(); // free the C++ object when done
   ```

## Using C++ on the server (Node.js runtime)

`cpp/compute_raw.cpp` compiles to **bare wasm32** with no standard library and no
Emscripten glue. It exposes a flat C ABI (`extern "C"`) that Node.js calls directly
through `WebAssembly.instantiate()`.

`app/api/compute/route.ts` reads `server-wasm/compute.wasm` from disk, compiles it
once, and reuses the same instance on every request.

With the dev server running, try:

```bash
# (a + b) * scale
curl "http://localhost:3000/api/compute?a=2&b=3&scale=10"
# → {"op":"add","a":2,"b":3,"scale":10,"result":50}

# nth Fibonacci number
curl "http://localhost:3000/api/compute?op=fib&n=10"
# → {"op":"fib","n":10,"result":55}
```

To add a server-side function:

1. Add an `extern "C"` function to `cpp/compute_raw.cpp`.
2. Add its symbol to the `--export=` list in `scripts/build-wasm.sh`.
3. Re-run `npm run build:wasm`.
4. Call it from the route — it appears on `instance.exports` as a plain function.

> **Why two files?** `cpp/compute.cpp` needs Emscripten's embind + JS glue (great for
> classes and strings in the browser). Bare wasm32 has zero runtime, which is ideal
> for compute-heavy pure functions on the server — but it only handles flat C types
> (ints, floats, pointers) that you marshal yourself.

## Troubleshooting

**`npm run build:wasm` → "The syntax of the command is incorrect."**
npm is running the script with `cmd.exe` instead of bash. Make sure `.npmrc` points
`script-shell` at Git Bash, or run `npm config set script-shell "C:\Program Files\Git\bin\bash.exe"`.

**`em++: command not found`**
Emscripten isn't installed or `emsdk_env.sh` isn't at `~/emsdk`. See [step 3](#3-set-up-emscripten),
or set the `EMSDK` environment variable to your emsdk directory.

**The button stays on "Loading WASM…"**
Do a hard refresh (**Ctrl+Shift+R**). If it persists, make sure `npm run build:wasm`
succeeded and that `public/wasm/compute.js` and `public/wasm/compute.wasm` exist.
