#pragma once

#include "types.hpp"

namespace wasm_compute {

/**
 * Deterministic block allocator over a fixed static linear-memory heap.
 * Supports explicit wasm_alloc / wasm_free calls from the TypeScript host
 * with magic-tag validation and adjacent-block coalescing.
 */
class HeapAllocator {
public:
  static constexpr u32 kHeapBytes = 4 * 1024 * 1024;  // 4 MiB
  static constexpr u32 kAlign = 8;

  HeapAllocator() = default;

  /** Allocate `size` bytes (8-byte aligned). Returns nullptr on invalid size or OOM. */
  u8* alloc(u32 size);

  /** Free a pointer previously returned by alloc(). Returns Ok or InvalidArgument. */
  StatusCode free(void* ptr);

  /** Reset the entire heap to a single free block. */
  void reset();

  u32 capacity() const { return kHeapBytes; }

private:
  struct alignas(8) BlockHeader {
    u32 size;   // payload size in bytes (excluding header)
    u32 magic;  // kMagicAlloc or kMagicFree
    BlockHeader* next;
  };

  static constexpr u32 kMagicAlloc = 0x5741534Du;  // "WASM"
  static constexpr u32 kMagicFree = 0x46524545u;   // "FREE"

  void ensureInit();
  void coalesce();

  alignas(8) u8 heap_[kHeapBytes]{};
  BlockHeader* head_ = nullptr;
  bool initialized_ = false;
};

/**
 * Fast resettable bump arena used internally for bounded parse trees
 * (e.g., JsonValue AST nodes) during a single WASM call.
 */
class ScratchArena {
public:
  ScratchArena(u8* buffer, u32 capacity) : buf_(buffer), cap_(capacity), used_(0) {}

  u8* allocBytes(u32 bytes, u32 align = 8) {
    if (buf_ == nullptr || bytes == 0) return nullptr;
    u32 mask = align > 0 ? (align - 1) : 0;
    u32 aligned = (used_ + mask) & ~mask;
    if (aligned > cap_ || bytes > cap_ - aligned) return nullptr;
    u8* ptr = buf_ + aligned;
    used_ = aligned + bytes;
    return ptr;
  }

  template <typename T>
  T* allocArray(u32 count) {
    if (count == 0) return nullptr;
    u32 bytes = count * static_cast<u32>(sizeof(T));
    u8* raw = allocBytes(bytes, alignof(T));
    if (raw == nullptr) return nullptr;
    return reinterpret_cast<T*>(raw);
  }

  void reset() { used_ = 0; }
  u32 used() const { return used_; }
  u32 remaining() const { return cap_ - used_; }

private:
  u8* buf_;
  u32 cap_;
  u32 used_;
};

}  // namespace wasm_compute
