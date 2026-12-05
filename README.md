# wasm-webapp

A [Next.js](https://nextjs.org) app that calls a C++ function compiled to **WebAssembly** from the browser.

The `cpp/compute.cpp` file is compiled with Emscripten into an ES module that is served from `public/wasm/` and loaded dynamically by the app.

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

This compiles `cpp/compute.cpp` and outputs:

- `public/wasm/compute.js`
- `public/wasm/compute.wasm`

> Re-run this step every time you change `cpp/compute.cpp`.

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
├── app/                 # Next.js app (page.tsx loads the wasm)
├── cpp/
│   └── compute.cpp      # C++ source compiled to wasm
├── public/wasm/         # Generated wasm output (served at /wasm/)
├── scripts/
│   └── build-wasm.sh    # Emscripten build script
├── .npmrc               # Uses Git Bash for npm scripts (Windows)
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
