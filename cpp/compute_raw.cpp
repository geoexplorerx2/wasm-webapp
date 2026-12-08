// Raw, dependency-free C functions compiled to bare wasm32.
//
// Unlike cpp/compute.cpp (which uses Emscripten's embind and therefore needs
// the Emscripten JS glue), this file targets plain wasm32 with no standard
// library. It exposes a flat C ABI that Node.js calls directly through
// WebAssembly.instantiate() — no JS glue, no runtime dependencies.
//
// Build: see scripts/build-wasm.sh (clang --target=wasm32 ...).

extern "C" {

// (a + b) * scale — mirrors the embind version in compute.cpp.
int add_scaled(int a, int b, int scale) {
  return (a + b) * scale;
}

// A small real-compute example: nth Fibonacci number (n >= 0).
// Returns -1 for invalid input. In wasm32, C `int` is an i32, which
// JavaScript receives as a plain `number`.
int fibonacci(int n) {
  if (n < 0) {
    return -1;
  }
  int a = 0;
  int b = 1;
  for (int i = 0; i < n; ++i) {
    int next = a + b;
    a = b;
    b = next;
  }
  return a;
}

}  // extern "C"
