#pragma once

#include "types.hpp"

namespace wasm_compute {

/** Demo compute class backing /api/compute compatibility exports. */
class MathDemo {
public:
  static i32 addScaled(i32 a, i32 b, i32 scale);
  static i32 fibonacci(i32 n);
};

}  // namespace wasm_compute
