// Bare wasm32 (no stdlib, no Emscripten) extern "C" export facade.
// Delegates all compute, memory management, JSON validation, and rule
// evaluation to cohesive C++ classes under cpp/include/ and cpp/src/.

#include "include/arena.hpp"
#include "include/crypto.hpp"
#include "include/json_parser.hpp"
#include "include/math_demo.hpp"
#include "include/rule_engine.hpp"
#include "include/types.hpp"

namespace {

using namespace wasm_compute;

// Static linear-memory regions (deterministic, zero OS syscalls).
alignas(8) u8 g_io[2 * 1024 * 1024];
alignas(8) u8 g_scratch[1024 * 1024];
HeapAllocator g_heap;
ErrorState g_error;

inline bool validSpan(const u8* ptr, u32 len) {
  return len == 0 || ptr != nullptr;
}

}  // namespace

extern "C" {

// --- Freestanding compiler intrinsics (required under -nostdlib) ---
void* memcpy(void* dst, const void* src, wasm_compute::usize n) {
  auto* d = static_cast<wasm_compute::u8*>(dst);
  const auto* s = static_cast<const wasm_compute::u8*>(src);
  for (wasm_compute::usize i = 0; i < n; ++i) {
    d[i] = s[i];
  }
  return dst;
}

void* memset(void* dst, int val, wasm_compute::usize n) {
  auto* d = static_cast<wasm_compute::u8*>(dst);
  const auto b = static_cast<wasm_compute::u8>(val);
  for (wasm_compute::usize i = 0; i < n; ++i) {
    d[i] = b;
  }
  return dst;
}

// --- Demo compatibility exports (/api/compute) ---
int add_scaled(int a, int b, int scale) {
  return wasm_compute::MathDemo::addScaled(a, b, scale);
}

int fibonacci(int n) {
  return wasm_compute::MathDemo::fibonacci(n);
}

// --- Shared I/O buffer (2 MiB fast-path) ---
unsigned char* io_buffer(void) { return g_io; }
unsigned int io_buffer_size(void) { return static_cast<unsigned int>(sizeof(g_io)); }

// --- Explicit linear-memory heap allocator (4 MiB) ---
unsigned char* wasm_alloc(unsigned int size) {
  return g_heap.alloc(size);
}

int wasm_free(void* ptr) {
  return static_cast<int>(g_heap.free(ptr));
}

// --- Structured error inspection ---
int last_error_code(void) { return static_cast<int>(g_error.code()); }
unsigned int last_error_offset(void) { return g_error.offset(); }
const char* last_error_message(void) { return g_error.message(); }
unsigned int last_error_message_len(void) { return g_error.messageLen(); }

// --- Cryptographic compute exports ---
int sha256(const unsigned char* in, unsigned int in_len, unsigned char* out) {
  g_error.clear();
  if (!validSpan(in, in_len) || out == nullptr) {
    g_error.set(StatusCode::InvalidArgument, "Invalid buffer passed to sha256", 0);
    return static_cast<int>(StatusCode::InvalidArgument);
  }
  wasm_compute::Sha256Hasher::hash(wasm_compute::ByteSpan{in, in_len}, out);
  return static_cast<int>(StatusCode::Ok);
}

int hmac_sha256(const unsigned char* key, unsigned int key_len,
                const unsigned char* msg, unsigned int msg_len,
                unsigned char* out) {
  g_error.clear();
  if (!validSpan(key, key_len) || !validSpan(msg, msg_len) || out == nullptr) {
    g_error.set(StatusCode::InvalidArgument, "Invalid buffer passed to hmac_sha256", 0);
    return static_cast<int>(StatusCode::InvalidArgument);
  }
  wasm_compute::HmacSha256Signer signer(wasm_compute::ByteSpan{key, key_len});
  signer.sign(wasm_compute::ByteSpan{msg, msg_len}, out);
  return static_cast<int>(StatusCode::Ok);
}

int verify_hmac_sha256(const unsigned char* key, unsigned int key_len,
                       const unsigned char* msg, unsigned int msg_len,
                       const unsigned char* sig, unsigned int sig_len) {
  g_error.clear();
  if (!validSpan(key, key_len) || !validSpan(msg, msg_len) || !validSpan(sig, sig_len)) {
    g_error.set(StatusCode::InvalidArgument, "Invalid buffer passed to verify_hmac_sha256", 0);
    return static_cast<int>(StatusCode::InvalidArgument);
  }
  wasm_compute::HmacSha256Signer signer(wasm_compute::ByteSpan{key, key_len});
  wasm_compute::StatusCode st = signer.verify(
      wasm_compute::ByteSpan{msg, msg_len},
      wasm_compute::ByteSpan{sig, sig_len});
  if (st != StatusCode::Ok) {
    g_error.set(st, "HMAC-SHA256 signature mismatch", 0);
  }
  return static_cast<int>(st);
}

int const_time_equal(const unsigned char* a, unsigned int a_len,
                     const unsigned char* b, unsigned int b_len) {
  return wasm_compute::ByteOps::constTimeEqual(
             wasm_compute::ByteSpan{a, a_len},
             wasm_compute::ByteSpan{b, b_len})
             ? 1
             : 0;
}

// --- Payload JSON validation ---
int validate_json_payload(const unsigned char* payload, unsigned int payload_len, unsigned int max_bytes) {
  wasm_compute::ScratchArena arena(g_scratch, static_cast<wasm_compute::u32>(sizeof(g_scratch)));
  wasm_compute::StatusCode st = wasm_compute::PayloadValidator::validateJson(
      wasm_compute::ByteSpan{payload, payload_len},
      max_bytes,
      arena,
      g_error);
  return static_cast<int>(st);
}

// --- Rule AST evaluation ---
int evaluate_rule_json(const unsigned char* rule_json, unsigned int rule_len,
                       const unsigned char* ctx_json, unsigned int ctx_len,
                       unsigned char* out_matched) {
  if (out_matched == nullptr) {
    g_error.set(StatusCode::InvalidArgument, "out_matched pointer is null", 0);
    return static_cast<int>(StatusCode::InvalidArgument);
  }
  *out_matched = 0;
  if (!validSpan(rule_json, rule_len) || !validSpan(ctx_json, ctx_len)) {
    g_error.set(StatusCode::InvalidArgument, "Invalid rule or context span", 0);
    return static_cast<int>(StatusCode::InvalidArgument);
  }

  wasm_compute::ScratchArena arena(g_scratch, static_cast<wasm_compute::u32>(sizeof(g_scratch)));
  bool matched = false;
  wasm_compute::StatusCode st = wasm_compute::RuleEvaluator::evaluate(
      wasm_compute::ByteSpan{rule_json, rule_len},
      wasm_compute::ByteSpan{ctx_json, ctx_len},
      arena,
      matched,
      g_error);
  *out_matched = matched ? 1 : 0;
  return static_cast<int>(st);
}

// --- Payload JSON transformation ---
int transform_payload_json(const unsigned char* rule_json, unsigned int rule_len,
                           const unsigned char* payload_json, unsigned int payload_len,
                           unsigned char* out_buf, unsigned int out_max_len,
                           unsigned int* out_len) {
  if (out_len == nullptr) {
    g_error.set(StatusCode::InvalidArgument, "out_len pointer is null", 0);
    return static_cast<int>(StatusCode::InvalidArgument);
  }
  *out_len = 0;
  if (!validSpan(rule_json, rule_len) || !validSpan(payload_json, payload_len)) {
    g_error.set(StatusCode::InvalidArgument, "Invalid rule or payload span", 0);
    return static_cast<int>(StatusCode::InvalidArgument);
  }

  wasm_compute::ScratchArena arena(g_scratch, static_cast<wasm_compute::u32>(sizeof(g_scratch)));
  wasm_compute::u32 written = 0;
  wasm_compute::StatusCode st = wasm_compute::RuleTransformer::transform(
      wasm_compute::ByteSpan{rule_json, rule_len},
      wasm_compute::ByteSpan{payload_json, payload_len},
      arena,
      out_buf,
      out_max_len,
      written,
      g_error);
  *out_len = written;
  return static_cast<int>(st);
}

}  // extern "C"
