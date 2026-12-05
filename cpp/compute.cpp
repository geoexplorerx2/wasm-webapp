#include <cstdint>

extern "C" {
  int32_t add_scaled(int32_t a, int32_t b, int32_t scale) {
    return (a + b) * scale;
  }
}