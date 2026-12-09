#pragma once

#include "types.hpp"

namespace wasm_compute {

/** Streaming and one-shot SHA-256 implementation (FIPS 180-4). */
class Sha256Hasher {
public:
  static constexpr u32 kDigestSize = 32;
  static constexpr u32 kBlockSize = 64;

  Sha256Hasher();

  void reset();
  void update(ByteSpan data);
  void finalize(u8 out[kDigestSize]);

  static void hash(ByteSpan data, u8 out[kDigestSize]);

private:
  static void transform(u32 state[8], const u8 block[kBlockSize]);

  u32 state_[8]{};
  u64 bitlen_ = 0;
  u8 buf_[kBlockSize]{};
  u32 buflen_ = 0;
};

/** HMAC-SHA256 signer & constant-time verifier (RFC 2104). */
class HmacSha256Signer {
public:
  static constexpr u32 kMacSize = 32;
  static constexpr u32 kBlockSize = 64;

  explicit HmacSha256Signer(ByteSpan key);
  ~HmacSha256Signer();

  void sign(ByteSpan message, u8 out[kMacSize]) const;
  StatusCode verify(ByteSpan message, ByteSpan expectedMac) const;

  /** Scrub key material from memory. */
  void clear();

private:
  u8 innerPad_[kBlockSize]{};
  u8 outerPad_[kBlockSize]{};
};

}  // namespace wasm_compute
