#include "include/math_demo.hpp"

namespace wasm_compute {

i32 MathDemo::addScaled(i32 a, i32 b, i32 scale) {
  return (a + b) * scale;
}

i32 MathDemo::fibonacci(i32 n) {
  if (n < 0) return -1;
  i32 a = 0;
  i32 b = 1;
  for (i32 i = 0; i < n; ++i) {
    i32 next = a + b;
    a = b;
    b = next;
  }
  return a;
}

}  // namespace wasm_compute
