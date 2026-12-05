#include <emscripten/bind.h>

// A simple counter class, exposed to JavaScript via embind.
class Counter {
public:
  explicit Counter(int start = 0) : value_(start) {}

  void increment(int by = 1) {
    value_ += by;
  }

  void decrement(int by = 1) {
    value_ -= by;
  }

  void reset(int to = 0) {
    value_ = to;
  }

  int get_value() const {
    return value_;
  }

private:
  int value_;
};

// Free function: (a + b) * scale
int add_scaled(int a, int b, int scale) {
  return (a + b) * scale;
}

EMSCRIPTEN_BINDINGS(compute) {
  emscripten::function("add_scaled", &add_scaled);

  emscripten::class_<Counter>("Counter")
      .constructor<int>()
      .function("increment", &Counter::increment)
      .function("decrement", &Counter::decrement)
      .function("reset", &Counter::reset)
      .function("getValue", &Counter::get_value);
}
