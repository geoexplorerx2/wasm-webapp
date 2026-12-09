#include "include/arena.hpp"

namespace wasm_compute {

void HeapAllocator::ensureInit() {
  if (initialized_) return;
  auto* first = reinterpret_cast<BlockHeader*>(heap_);
  first->size = kHeapBytes - static_cast<u32>(sizeof(BlockHeader));
  first->magic = kMagicFree;
  first->next = nullptr;
  head_ = first;
  initialized_ = true;
}

void HeapAllocator::reset() {
  initialized_ = false;
  ensureInit();
}

u8* HeapAllocator::alloc(u32 size) {
  ensureInit();
  if (size == 0 || size > kHeapBytes - static_cast<u32>(sizeof(BlockHeader))) {
    return nullptr;
  }

  // Align size up to 8 bytes without overflow.
  u32 alignedSize = (size + (kAlign - 1)) & ~(kAlign - 1);
  if (alignedSize < size) return nullptr;

  BlockHeader* cur = head_;
  while (cur != nullptr) {
    if (cur->magic == kMagicFree && cur->size >= alignedSize) {
      u32 remaining = cur->size - alignedSize;
      u32 minSplit = static_cast<u32>(sizeof(BlockHeader)) + kAlign;
      if (remaining >= minSplit) {
        auto* nextBlock = reinterpret_cast<BlockHeader*>(
            reinterpret_cast<u8*>(cur) + sizeof(BlockHeader) + alignedSize);
        nextBlock->size = remaining - static_cast<u32>(sizeof(BlockHeader));
        nextBlock->magic = kMagicFree;
        nextBlock->next = cur->next;
        cur->size = alignedSize;
        cur->next = nextBlock;
      }
      cur->magic = kMagicAlloc;
      return reinterpret_cast<u8*>(cur) + sizeof(BlockHeader);
    }
    cur = cur->next;
  }
  return nullptr;
}

StatusCode HeapAllocator::free(void* ptr) {
  ensureInit();
  if (ptr == nullptr) return StatusCode::InvalidArgument;

  auto* bytePtr = static_cast<u8*>(ptr);
  const u8* minPtr = heap_ + sizeof(BlockHeader);
  const u8* maxPtr = heap_ + kHeapBytes;
  if (bytePtr < minPtr || bytePtr >= maxPtr) {
    return StatusCode::InvalidArgument;
  }

  auto* hdr = reinterpret_cast<BlockHeader*>(bytePtr - sizeof(BlockHeader));
  if (hdr->magic != kMagicAlloc) {
    return StatusCode::InvalidArgument;
  }

  hdr->magic = kMagicFree;
  coalesce();
  return StatusCode::Ok;
}

void HeapAllocator::coalesce() {
  BlockHeader* cur = head_;
  while (cur != nullptr && cur->next != nullptr) {
    if (cur->magic == kMagicFree && cur->next->magic == kMagicFree) {
      u8* expectedNext = reinterpret_cast<u8*>(cur) + sizeof(BlockHeader) + cur->size;
      if (expectedNext == reinterpret_cast<u8*>(cur->next)) {
        cur->size += static_cast<u32>(sizeof(BlockHeader)) + cur->next->size;
        cur->next = cur->next->next;
        continue;
      }
    }
    cur = cur->next;
  }
}

}  // namespace wasm_compute
