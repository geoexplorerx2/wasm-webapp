// Raw, dependency-free C++ compiled to bare wasm32 (no stdlib, no Emscripten).
//
// Exposes a flat C ABI that Node.js calls through WebAssembly.instantiate().
// Bytes are passed in/out via a shared I/O buffer (io_buffer / io_buffer_size):
// the TypeScript adapter writes inputs into it and reads digests back out.
//
// Compute primitives added for the webhook platform:
//   - SHA-256          (payload hashing / integrity)
//   - HMAC-SHA256      (signature verification)
//   - constant-time equality (signature comparison)
//
// Build: scripts/build-wasm.sh (clang --target=wasm32 ...).
// Self-test vector: SHA-256("abc") =
//   ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad

extern "C" {

// --- original demo functions (kept for compatibility) ---
int add_scaled(int a, int b, int scale) {
  return (a + b) * scale;
}

int fibonacci(int n) {
  if (n < 0) return -1;
  int a = 0;
  int b = 1;
  for (int i = 0; i < n; ++i) {
    int next = a + b;
    a = b;
    b = next;
  }
  return a;
}

// --- shared I/O buffer (2 MiB) ---
static unsigned char io[2 * 1024 * 1024];

unsigned char* io_buffer(void) { return io; }
unsigned int io_buffer_size(void) { return (unsigned int)sizeof(io); }

// --- SHA-256 ---
static const unsigned int K[64] = {
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
};

#define ROTR(x, n) (((x) >> (n)) | ((x) << (32 - (n))))

typedef struct {
  unsigned int state[8];
  unsigned long long bitlen;
  unsigned char buf[64];
  unsigned int buflen;
} sha256_ctx;

static void sha256_transform(unsigned int state[8], const unsigned char block[64]) {
  unsigned int w[64];
  unsigned int a, b, c, d, e, f, g, h, t1, t2;
  int i;
  for (i = 0; i < 16; ++i) {
    w[i] = ((unsigned int)block[i * 4] << 24) |
           ((unsigned int)block[i * 4 + 1] << 16) |
           ((unsigned int)block[i * 4 + 2] << 8) |
           ((unsigned int)block[i * 4 + 3]);
  }
  for (i = 16; i < 64; ++i) {
    unsigned int s0 = ROTR(w[i - 15], 7) ^ ROTR(w[i - 15], 18) ^ (w[i - 15] >> 3);
    unsigned int s1 = ROTR(w[i - 2], 17) ^ ROTR(w[i - 2], 19) ^ (w[i - 2] >> 10);
    w[i] = w[i - 16] + s0 + w[i - 7] + s1;
  }
  a = state[0]; b = state[1]; c = state[2]; d = state[3];
  e = state[4]; f = state[5]; g = state[6]; h = state[7];
  for (i = 0; i < 64; ++i) {
    unsigned int S1 = ROTR(e, 6) ^ ROTR(e, 11) ^ ROTR(e, 25);
    unsigned int ch = (e & f) ^ ((~e) & g);
    t1 = h + S1 + ch + K[i] + w[i];
    unsigned int S0 = ROTR(a, 2) ^ ROTR(a, 13) ^ ROTR(a, 22);
    unsigned int maj = (a & b) ^ (a & c) ^ (b & c);
    t2 = S0 + maj;
    h = g; g = f; f = e; e = d + t1;
    d = c; c = b; b = a; a = t1 + t2;
  }
  state[0] += a; state[1] += b; state[2] += c; state[3] += d;
  state[4] += e; state[5] += f; state[6] += g; state[7] += h;
}

static void sha256_init(sha256_ctx* c) {
  c->state[0] = 0x6a09e667; c->state[1] = 0xbb67ae85;
  c->state[2] = 0x3c6ef372; c->state[3] = 0xa54ff53a;
  c->state[4] = 0x510e527f; c->state[5] = 0x9b05688c;
  c->state[6] = 0x1f83d9ab; c->state[7] = 0x5be0cd19;
  c->bitlen = 0;
  c->buflen = 0;
}

static void sha256_update(sha256_ctx* c, const unsigned char* data, unsigned int len) {
  unsigned int i;
  for (i = 0; i < len; ++i) {
    c->buf[c->buflen++] = data[i];
    if (c->buflen == 64) {
      sha256_transform(c->state, c->buf);
      c->bitlen += 512;
      c->buflen = 0;
    }
  }
}

static void sha256_final(sha256_ctx* c, unsigned char* out) {
  unsigned long long bitlen = c->bitlen + (unsigned long long)c->buflen * 8;
  unsigned char pad = 0x80;
  unsigned char lenbuf[8];
  int i;

  sha256_update(c, &pad, 1);
  while (c->buflen != 56) {
    unsigned char zero = 0;
    sha256_update(c, &zero, 1);
  }
  for (i = 0; i < 8; ++i) {
    lenbuf[7 - i] = (unsigned char)(bitlen & 0xff);
    bitlen >>= 8;
  }
  sha256_update(c, lenbuf, 8);

  for (i = 0; i < 8; ++i) {
    out[i * 4]     = (unsigned char)(c->state[i] >> 24);
    out[i * 4 + 1] = (unsigned char)(c->state[i] >> 16);
    out[i * 4 + 2] = (unsigned char)(c->state[i] >> 8);
    out[i * 4 + 3] = (unsigned char)(c->state[i]);
  }
}

int sha256(const unsigned char* in, unsigned int in_len, unsigned char* out) {
  sha256_ctx ctx;
  sha256_init(&ctx);
  sha256_update(&ctx, in, in_len);
  sha256_final(&ctx, out);
  return 0;
}

// --- HMAC-SHA256 ---
int hmac_sha256(const unsigned char* key, unsigned int key_len,
                const unsigned char* msg, unsigned int msg_len,
                unsigned char* out) {
  unsigned char k[64];
  unsigned char inner_pad[64];
  unsigned char outer_pad[64];
  unsigned char h_inner[32];
  sha256_ctx ctx;
  unsigned int i;

  if (key_len > 64) {
    sha256(key, key_len, h_inner);
    for (i = 0; i < 32; ++i) k[i] = h_inner[i];
    for (i = 32; i < 64; ++i) k[i] = 0;
  } else {
    for (i = 0; i < key_len; ++i) k[i] = key[i];
    for (i = key_len; i < 64; ++i) k[i] = 0;
  }
  for (i = 0; i < 64; ++i) inner_pad[i] = k[i] ^ 0x36;
  for (i = 0; i < 64; ++i) outer_pad[i] = k[i] ^ 0x5c;

  sha256_init(&ctx);
  sha256_update(&ctx, inner_pad, 64);
  sha256_update(&ctx, msg, msg_len);
  sha256_final(&ctx, h_inner);

  sha256_init(&ctx);
  sha256_update(&ctx, outer_pad, 64);
  sha256_update(&ctx, h_inner, 32);
  sha256_final(&ctx, out);
  return 0;
}

// --- constant-time equality (for signature comparison) ---
int const_time_equal(const unsigned char* a, unsigned int a_len,
                     const unsigned char* b, unsigned int b_len) {
  unsigned int diff = a_len ^ b_len;
  unsigned int i;
  unsigned int n = (a_len < b_len) ? a_len : b_len;
  for (i = 0; i < n; ++i) {
    diff |= (unsigned int)(a[i] ^ b[i]);
  }
  return diff == 0 ? 1 : 0;
}

}  // extern "C"
