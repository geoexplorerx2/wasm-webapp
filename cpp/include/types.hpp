#pragma once

namespace wasm_compute {

using u8 = unsigned char;
using u16 = unsigned short;
using u32 = unsigned int;
using u64 = unsigned long long;
using i32 = int;
using i64 = long long;
using f64 = double;
using usize = __SIZE_TYPE__;

/** Explicit status codes returned across the WASM C ABI boundary. */
enum class StatusCode : i32 {
  Ok = 0,
  InvalidArgument = 1,
  BufferTooSmall = 2,
  OutOfMemory = 3,
  SignatureMismatch = 4,
  MalformedJson = 5,
  MaxDepthExceeded = 6,
  InvalidRule = 7,
  ValidationFailed = 8,
};

/** Non-owning immutable byte slice with explicit bounds checking. */
struct ByteSpan {
  const u8* data = nullptr;
  u32 len = 0;

  constexpr ByteSpan() = default;
  constexpr ByteSpan(const u8* ptr, u32 length) : data(ptr), len(length) {}

  bool empty() const { return len == 0 || data == nullptr; }

  u8 at(u32 index) const {
    return (data != nullptr && index < len) ? data[index] : 0;
  }

  ByteSpan slice(u32 start, u32 count) const {
    if (data == nullptr || start >= len) return ByteSpan{};
    u32 avail = len - start;
    u32 n = count < avail ? count : avail;
    return ByteSpan{data + start, n};
  }

  bool equals(ByteSpan other) const {
    if (len != other.len) return false;
    if (len == 0) return true;
    if (data == nullptr || other.data == nullptr) return false;
    for (u32 i = 0; i < len; ++i) {
      if (data[i] != other.data[i]) return false;
    }
    return true;
  }

  bool equalsLiteral(const char* lit) const {
    if (lit == nullptr) return false;
    u32 i = 0;
    while (lit[i] != '\0') {
      if (i >= len || data[i] != static_cast<u8>(lit[i])) return false;
      ++i;
    }
    return i == len;
  }

  bool contains(ByteSpan needle) const {
    if (needle.len == 0) return true;
    if (needle.len > len || data == nullptr || needle.data == nullptr) return false;
    u32 limit = len - needle.len;
    for (u32 i = 0; i <= limit; ++i) {
      bool match = true;
      for (u32 j = 0; j < needle.len; ++j) {
        if (data[i + j] != needle.data[j]) {
          match = false;
          break;
        }
      }
      if (match) return true;
    }
    return false;
  }
};

/** Bounded byte operations (freestanding, no libc dependency). */
class ByteOps {
public:
  static void copy(u8* dst, const u8* src, u32 len) {
    if (dst == nullptr || src == nullptr || len == 0) return;
    for (u32 i = 0; i < len; ++i) {
      dst[i] = src[i];
    }
  }

  static void zero(u8* dst, u32 len) {
    if (dst == nullptr || len == 0) return;
    for (u32 i = 0; i < len; ++i) {
      dst[i] = 0;
    }
  }

  /** Constant-time byte comparison to prevent timing side-channels. */
  static bool constTimeEqual(ByteSpan a, ByteSpan b) {
    u32 diff = a.len ^ b.len;
    u32 n = a.len < b.len ? a.len : b.len;
    if (n > 0 && (a.data == nullptr || b.data == nullptr)) return false;
    for (u32 i = 0; i < n; ++i) {
      diff |= static_cast<u32>(a.data[i] ^ b.data[i]);
    }
    return diff == 0;
  }
};

/** Fixed-capacity structured error state queryable across the WASM boundary. */
class ErrorState {
public:
  static constexpr u32 kMaxMessage = 128;

  void clear() {
    code_ = StatusCode::Ok;
    offset_ = 0;
    msgLen_ = 0;
    message_[0] = '\0';
  }

  void set(StatusCode code, const char* msg, u32 offset = 0) {
    code_ = code;
    offset_ = offset;
    msgLen_ = 0;
    if (msg != nullptr) {
      while (msg[msgLen_] != '\0' && msgLen_ + 1 < kMaxMessage) {
        message_[msgLen_] = msg[msgLen_];
        ++msgLen_;
      }
    }
    message_[msgLen_] = '\0';
  }

  StatusCode code() const { return code_; }
  u32 offset() const { return offset_; }
  const char* message() const { return message_; }
  u32 messageLen() const { return msgLen_; }

private:
  StatusCode code_ = StatusCode::Ok;
  u32 offset_ = 0;
  u32 msgLen_ = 0;
  char message_[kMaxMessage]{};
};

}  // namespace wasm_compute
