# How to Install Emscripten (`emsdk`)

Step-by-step guide to install and configure the Emscripten SDK (`emsdk`) so you can recompile the C++/WebAssembly compute module in this repository.

> You only need `emsdk` if you modify the C++ files under `cpp/`. A prebuilt `server-wasm/compute.wasm` and its SHA-256 checksum sidecar (`server-wasm/compute.wasm.sha256`) are already committed to the repository.

---

## Prerequisites

- **Git**
- **Python 3** (required by `emsdk` tools)
- On **Windows**: Git Bash (included with Git for Windows)

---

## Option 1: macOS / Linux / Git Bash on Windows

### Step 1: Clone `emsdk`

Clone into your home directory (the default location `scripts/build-wasm.sh` expects):

```bash
git clone https://github.com/emscripten-core/emsdk.git ~/emsdk
cd ~/emsdk
```

### Step 2: Install and activate the latest SDK

```bash
./emsdk install latest
./emsdk activate latest
```

### Step 3: Verify installation

Load the environment in your current shell and verify `em++` and `clang`:

```bash
source ~/emsdk/emsdk_env.sh
em++ --version
~/emsdk/upstream/bin/clang --version
```

---

## Option 2: Windows PowerShell

### Step 1: Clone `emsdk`

```powershell
git clone https://github.com/emscripten-core/emsdk.git "$env:USERPROFILE\emsdk"
cd "$env:USERPROFILE\emsdk"
```

### Step 2: Install and activate the latest SDK

```powershell
.\emsdk.bat install latest
.\emsdk.bat activate latest
```

### Step 3: Verify installation

```powershell
.\emsdk_env.bat
em++ --version
```

---

## Building the Project's WebAssembly Module

Return to the project root directory and run:

### Active server module (`server-wasm/compute.wasm`)

If `emsdk` is installed at `~/emsdk`:

```bash
npm run build:wasm
```

If `emsdk` is installed somewhere else, set `EMSDK` explicitly:

```bash
# Git Bash / macOS / Linux
EMSDK=/path/to/emsdk npm run build:wasm
```

```powershell
# Windows PowerShell
$env:EMSDK = "C:\path\to\emsdk"
npm run build:wasm
```

This command compiles `cpp/compute_raw.cpp` and `cpp/src/*.cpp` into bare `wasm32` (`server-wasm/compute.wasm`) and automatically updates `server-wasm/compute.wasm.sha256`.

### Optional legacy browser demo

The Emscripten browser demo (`cpp/compute.cpp` -> `public/wasm/compute.{js,wasm}`) is unused by the main console. Only build it if you explicitly need it:

```bash
bash scripts/build-wasm.sh --with-browser-demo
```

---

## Step 4: Verify the build with tests

After rebuilding `server-wasm/compute.wasm`, run the automated test suite to confirm checksum integrity and Wasm/Node parity:

```bash
npm test
```

---

## Troubleshooting

- **`error: emsdk not found at ...`**: Set the `EMSDK` environment variable to the folder containing `emsdk_env.sh`.
- **`npm run build:wasm` fails with shell syntax errors on Windows**: Confirm `.npmrc` points `script-shell` to Git Bash (`C:\Program Files\Git\bin\bash.exe`).
- **Python not found**: Install Python 3 and ensure `python3` (macOS/Linux) or `python` (Windows) is on your `PATH`.
- **Wasm checksum mismatch at runtime**: Re-run `npm run build:wasm` so `server-wasm/compute.wasm.sha256` matches the newly compiled binary. If the mismatch persists, the server safely falls back to `NodeCryptoComputeAdapter`.
