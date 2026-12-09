#pragma once

#include "arena.hpp"
#include "types.hpp"

namespace wasm_compute {

enum class JsonType : u8 {
  Null = 0,
  Bool = 1,
  Number = 2,
  String = 3,
  Array = 4,
  Object = 5,
};

struct JsonValue;

struct JsonMember {
  ByteSpan key;
  JsonValue* value = nullptr;
};

struct JsonValue {
  JsonType type = JsonType::Null;
  bool boolVal = false;
  f64 numVal = 0.0;
  ByteSpan strVal;  // raw or unescaped string bytes
  JsonValue* items = nullptr;
  JsonMember* members = nullptr;
  u32 count = 0;

  /** Look up a direct child property on an Object. */
  const JsonValue* getProperty(ByteSpan key) const;

  /** Look up a dot-separated path (e.g. "metadata.sourceIp"). */
  const JsonValue* findPath(ByteSpan dotPath) const;
};

/**
 * Freestanding RFC 8259 JSON parser & validator.
 * Enforces strict depth limits (kMaxDepth = 32) and bounded arena allocation.
 */
class JsonParser {
public:
  static constexpr u32 kMaxDepth = 32;

  static StatusCode parse(ByteSpan input, ScratchArena& arena, JsonValue& outRoot, ErrorState& err);

private:
  JsonParser(ByteSpan input, ScratchArena& arena, ErrorState& err)
      : input_(input), pos_(0), depth_(0), arena_(arena), err_(err) {}

  StatusCode parseValue(JsonValue& out);
  StatusCode parseObject(JsonValue& out);
  StatusCode parseArray(JsonValue& out);
  StatusCode parseString(ByteSpan& out);
  StatusCode parseNumber(f64& out);
  StatusCode parseLiteral(const char* lit, u32 litLen);

  void skipWhitespace();
  bool eof() const { return pos_ >= input_.len; }
  u8 peek() const { return input_.at(pos_); }

  ByteSpan input_;
  u32 pos_;
  u32 depth_;
  ScratchArena& arena_;
  ErrorState& err_;
};

/** Validates inbound/outbound webhook payloads against size and JSON structure rules. */
class PayloadValidator {
public:
  static StatusCode validateJson(ByteSpan payload, u32 maxBytes, ScratchArena& arena, ErrorState& err);
};

}  // namespace wasm_compute
