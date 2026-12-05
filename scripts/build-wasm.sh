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
  -sEXPORTED_FUNCTIONS=_add_scaled,_malloc,_free \
  -o public/wasm/compute.js

echo "built public/wasm/compute.js and public/wasm/compute.wasm"
