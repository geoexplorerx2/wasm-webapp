#!/usr/bin/env bash
set -euo pipefail

# Locate the Emscripten SDK. Override with EMSDK if it lives elsewhere.
EMSDK="${EMSDK:-$HOME/emsdk}"

if [[ ! -f "$EMSDK/emsdk_env.sh" ]]; then
  echo "error: emsdk not found at $EMSDK" >&2
  echo "set EMSDK to your emsdk directory, e.g. EMSDK=/c/emsdk npm run build:wasm" >&2
  exit 1
fi

# Activate emsdk so em++, clang, and wasm-ld are on PATH.
# shellcheck disable=SC1091
source "$EMSDK/emsdk_env.sh"

mkdir -p public/wasm

em++ cpp/compute.cpp \
  -O3 \
  -flto \
  -sSTRICT \
  -sEXPORT_ES6 \
  -sENVIRONMENT=web \
  -sALLOW_MEMORY_GROWTH \
  -lembind \
  --no-entry \
  -o public/wasm/compute.js

echo "built public/wasm/compute.js and public/wasm/compute.wasm"

# --- Server target: bare wasm32 (no Emscripten runtime) ---
# Compiles cpp/compute_raw.cpp to a freestanding .wasm that Node.js loads
# directly via WebAssembly.instantiate(). No JS glue, no fs/env access.
# Kept out of public/ so it is never served to browsers.
#
# clang is invoked by full path because emsdk_env.sh only puts em++/emcc on
# PATH, not upstream/bin where the raw clang + wasm-ld live.
mkdir -p server-wasm

"$EMSDK/upstream/bin/clang" --target=wasm32 -O3 -nostdlib \
  -Wl,--no-entry \
  -Wl,--export=add_scaled \
  -Wl,--export=fibonacci \
  -Wl,--export=sha256 \
  -Wl,--export=hmac_sha256 \
  -Wl,--export=const_time_equal \
  -Wl,--export=io_buffer \
  -Wl,--export=io_buffer_size \
  -Wl,--export-memory \
  -o server-wasm/compute.wasm cpp/compute_raw.cpp

echo "built server-wasm/compute.wasm"
