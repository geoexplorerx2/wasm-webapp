#include "include/crypto.hpp"

namespace wasm_compute {

namespace {

inline u32 rotr(u32 x, u32 n) {
  return (x >> n) | (x << (32 - n));
}

constexpr u32 kSha256K[64] = {
  0x428a2f98u, 0x71374491u, 0xb5c0fbcfu, 0xe9b5dba5u, 0x3956c25bu, 0x59f111f1u, 0x923f82a4u, 0xab1c5ed5u,
  0xd807aa98u, 0x12835b01u, 0x243185beu, 0x550c7dc3u, 0x72be5d74u, 0x80deb1feu, 0x9bdc06a7u, 0xc19bf174u,
  0xe49b69c1u, 0xefbe4786u, 0x0fc19dc6u, 0x240ca1ccu, 0x2de92c6fu, 0x4a7484aau, 0x5cb0a9dcu, 0x76f988dau,
  0x983e5152u, 0xa831c66du, 0xb00327c8u, 0xbf597fc7u, 0xc6e00bf3u, 0xd5a79147u, 0x06ca6351u, 0x14292967u,
  0x27b70a85u, 0x2e1b2138u, 0x4d2c6dfcu, 0x53380d13u, 0x650a7354u, 0x766a0abbu, 0x81c2c92eu, 0x92722c85u,
  0xa2bfe8a1u, 0xa81a664bu, 0xc24b8b70u, 0xc76c51a3u, 0xd192e819u, 0xd6990624u, 0xf40e3585u, 0x106aa070u,
  0x19a4c116u, 0x1e376c08u, 0x2748774cu, 0x34b0bcb5u, 0x391c0cb3u, 0x4ed8aa4au, 0x5b9cca4fu, 0x682e6ff3u,
  0x748f82eeu, 0x78a5636fu, 0x84c87814u, 0x8cc70208u, 0x90befffau, 0xa4506cebu, 0xbef9a3f7u, 0xc67178f2u,
};

}  // namespace

Sha256Hasher::Sha256Hasher() {
  reset();
}

void Sha256Hasher::reset() {
  state_[0] = 0x6a09e667u;
  state_[1] = 0xbb67ae85u;
  state_[2] = 0x3c6ef372u;
  state_[3] = 0xa54ff53au;
  state_[4] = 0x510e527fu;
  state_[5] = 0x9b05688cu;
  state_[6] = 0x1f83d9abu;
  state_[7] = 0x5be0cd19u;
  bitlen_ = 0;
  buflen_ = 0;
}

void Sha256Hasher::transform(u32 state[8], const u8 block[kBlockSize]) {
  u32 w[64];
  for (u32 i = 0; i < 16; ++i) {
    w[i] = (static_cast<u32>(block[i * 4]) << 24) |
           (static_cast<u32>(block[i * 4 + 1]) << 16) |
           (static_cast<u32>(block[i * 4 + 2]) << 8) |
           static_cast<u32>(block[i * 4 + 3]);
  }
  for (u32 i = 16; i < 64; ++i) {
    u32 s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >> 3);
    u32 s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >> 10);
    w[i] = w[i - 16] + s0 + w[i - 7] + s1;
  }

  u32 a = state[0], b = state[1], c = state[2], d = state[3];
  u32 e = state[4], f = state[5], g = state[6], h = state[7];

  for (u32 i = 0; i < 64; ++i) {
    u32 s1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
    u32 ch = (e & f) ^ ((~e) & g);
    u32 t1 = h + s1 + ch + kSha256K[i] + w[i];
    u32 s0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
    u32 maj = (a & b) ^ (a & c) ^ (b & c);
    u32 t2 = s0 + maj;

    h = g;
    g = f;
    f = e;
    e = d + t1;
    d = c;
    c = b;
    b = a;
    a = t1 + t2;
  }

  state[0] += a;
  state[1] += b;
  state[2] += c;
  state[3] += d;
  state[4] += e;
  state[5] += f;
  state[6] += g;
  state[7] += h;
}

void Sha256Hasher::update(ByteSpan data) {
  if (data.empty()) return;
  for (u32 i = 0; i < data.len; ++i) {
    buf_[buflen_++] = data.data[i];
    if (buflen_ == kBlockSize) {
      transform(state_, buf_);
      bitlen_ += 512;
      buflen_ = 0;
    }
  }
}

void Sha256Hasher::finalize(u8 out[kDigestSize]) {
  u64 totalBits = bitlen_ + static_cast<u64>(buflen_) * 8ULL;
  u8 pad = 0x80;
  update(ByteSpan{&pad, 1});

  u8 zero = 0;
  while (buflen_ != 56) {
    update(ByteSpan{&zero, 1});
  }

  u8 lenbuf[8];
  for (u32 i = 0; i < 8; ++i) {
    lenbuf[7 - i] = static_cast<u8>(totalBits & 0xffu);
    totalBits >>= 8;
  }
  update(ByteSpan{lenbuf, 8});

  for (u32 i = 0; i < 8; ++i) {
    out[i * 4] = static_cast<u8>(state_[i] >> 24);
    out[i * 4 + 1] = static_cast<u8>(state_[i] >> 16);
    out[i * 4 + 2] = static_cast<u8>(state_[i] >> 8);
    out[i * 4 + 3] = static_cast<u8>(state_[i]);
  }
}

void Sha256Hasher::hash(ByteSpan data, u8 out[kDigestSize]) {
  Sha256Hasher hasher;
  hasher.update(data);
  hasher.finalize(out);
}

// --- HmacSha256Signer ---

HmacSha256Signer::HmacSha256Signer(ByteSpan key) {
  u8 k[kBlockSize];
  ByteOps::zero(k, kBlockSize);

  if (key.len > kBlockSize) {
    u8 hashed[Sha256Hasher::kDigestSize];
    Sha256Hasher::hash(key, hashed);
    ByteOps::copy(k, hashed, Sha256Hasher::kDigestSize);
    ByteOps::zero(hashed, Sha256Hasher::kDigestSize);
  } else if (!key.empty()) {
    ByteOps::copy(k, key.data, key.len);
  }

  for (u32 i = 0; i < kBlockSize; ++i) {
    innerPad_[i] = static_cast<u8>(k[i] ^ 0x36u);
    outerPad_[i] = static_cast<u8>(k[i] ^ 0x5cu);
  }
  ByteOps::zero(k, kBlockSize);
}

HmacSha256Signer::~HmacSha256Signer() {
  clear();
}

void HmacSha256Signer::clear() {
  ByteOps::zero(innerPad_, kBlockSize);
  ByteOps::zero(outerPad_, kBlockSize);
}

void HmacSha256Signer::sign(ByteSpan message, u8 out[kMacSize]) const {
  u8 innerDigest[Sha256Hasher::kDigestSize];

  Sha256Hasher ctx;
  ctx.update(ByteSpan{innerPad_, kBlockSize});
  ctx.update(message);
  ctx.finalize(innerDigest);

  ctx.reset();
  ctx.update(ByteSpan{outerPad_, kBlockSize});
  ctx.update(ByteSpan{innerDigest, Sha256Hasher::kDigestSize});
  ctx.finalize(out);

  ByteOps::zero(innerDigest, Sha256Hasher::kDigestSize);
}

StatusCode HmacSha256Signer::verify(ByteSpan message, ByteSpan expectedMac) const {
  if (expectedMac.len != kMacSize || expectedMac.data == nullptr) {
    return StatusCode::SignatureMismatch;
  }
  u8 computed[kMacSize];
  sign(message, computed);
  bool eq = ByteOps::constTimeEqual(ByteSpan{computed, kMacSize}, expectedMac);
  ByteOps::zero(computed, kMacSize);
  return eq ? StatusCode::Ok : StatusCode::SignatureMismatch;
}

}  // namespace wasm_compute
