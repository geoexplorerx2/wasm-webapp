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

# Legacy browser demo (unused by the main webhook console) is opt-in so it
# does not drift from the active bare wasm32 server compute engine.
BUILD_BROWSER_DEMO="${BUILD_BROWSER_DEMO:-false}"
if [[ "${1:-}" == "--with-browser-demo" ]]; then
  BUILD_BROWSER_DEMO="true"
fi

if [[ "$BUILD_BROWSER_DEMO" == "true" ]]; then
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

  echo "built legacy browser demo: public/wasm/compute.js and public/wasm/compute.wasm"
else
  echo "skipping legacy Emscripten browser demo (pass --with-browser-demo to build)"
fi

# --- Server target: bare wasm32 (no Emscripten runtime) ---
# Compiles cpp/compute_raw.cpp to a freestanding .wasm that Node.js loads
# directly via WebAssembly.instantiate(). No JS glue, no fs/env access.
# Kept out of public/ so it is never served to browsers.
#
# clang is invoked by full path because emsdk_env.sh only puts em++/emcc on
# PATH, not upstream/bin where the raw clang + wasm-ld live.
mkdir -p server-wasm

"$EMSDK/upstream/bin/clang" --target=wasm32 -std=c++17 -O3 -nostdlib \
  -fno-exceptions -fno-rtti -fno-builtin -Icpp \
  -Wl,--no-entry \
  -Wl,--export=add_scaled \
  -Wl,--export=fibonacci \
  -Wl,--export=io_buffer \
  -Wl,--export=io_buffer_size \
  -Wl,--export=wasm_alloc \
  -Wl,--export=wasm_free \
  -Wl,--export=last_error_code \
  -Wl,--export=last_error_offset \
  -Wl,--export=last_error_message \
  -Wl,--export=last_error_message_len \
  -Wl,--export=sha256 \
  -Wl,--export=hmac_sha256 \
  -Wl,--export=verify_hmac_sha256 \
  -Wl,--export=const_time_equal \
  -Wl,--export=validate_json_payload \
  -Wl,--export=evaluate_rule_json \
  -Wl,--export=transform_payload_json \
  -Wl,--export-memory \
  -o server-wasm/compute.wasm \
  cpp/compute_raw.cpp \
  cpp/src/arena.cpp \
  cpp/src/crypto.cpp \
  cpp/src/json_parser.cpp \
  cpp/src/rule_engine.cpp \
  cpp/src/math_demo.cpp

echo "built server-wasm/compute.wasm"

if command -v sha256sum >/dev/null 2>&1; then
  sha256sum server-wasm/compute.wasm > server-wasm/compute.wasm.sha256
elif command -v shasum >/dev/null 2>&1; then
  shasum -a 256 server-wasm/compute.wasm > server-wasm/compute.wasm.sha256
else
  node -e "const fs=require('fs'),c=require('crypto');const h=c.createHash('sha256').update(fs.readFileSync('server-wasm/compute.wasm')).digest('hex');fs.writeFileSync('server-wasm/compute.wasm.sha256', h+'  server-wasm/compute.wasm\n');"
fi

echo "wrote server-wasm/compute.wasm.sha256"
