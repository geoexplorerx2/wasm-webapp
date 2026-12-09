#include "include/json_parser.hpp"

namespace wasm_compute {

const JsonValue* JsonValue::getProperty(ByteSpan key) const {
  if (type != JsonType::Object || members == nullptr) return nullptr;
  for (u32 i = 0; i < count; ++i) {
    if (members[i].key.equals(key)) {
      return members[i].value;
    }
  }
  return nullptr;
}

const JsonValue* JsonValue::findPath(ByteSpan dotPath) const {
  if (dotPath.empty()) return nullptr;
  const JsonValue* cur = this;
  u32 start = 0;
  for (u32 i = 0; i <= dotPath.len; ++i) {
    if (i == dotPath.len || dotPath.data[i] == '.') {
      ByteSpan segment = dotPath.slice(start, i - start);
      if (segment.empty()) return nullptr;
      cur = cur->getProperty(segment);
      if (cur == nullptr) return nullptr;
      start = i + 1;
    }
  }
  return cur;
}

namespace {

inline bool isDigit(u8 c) {
  return c >= '0' && c <= '9';
}

inline i32 hexVal(u8 c) {
  if (c >= '0' && c <= '9') return c - '0';
  if (c >= 'a' && c <= 'f') return 10 + (c - 'a');
  if (c >= 'A' && c <= 'F') return 10 + (c - 'A');
  return -1;
}

}  // namespace

StatusCode JsonParser::parse(ByteSpan input, ScratchArena& arena, JsonValue& outRoot, ErrorState& err) {
  err.clear();
  if (input.empty()) {
    err.set(StatusCode::MalformedJson, "Empty JSON input", 0);
    return StatusCode::MalformedJson;
  }

  JsonParser parser(input, arena, err);
  parser.skipWhitespace();
  StatusCode st = parser.parseValue(outRoot);
  if (st != StatusCode::Ok) return st;

  parser.skipWhitespace();
  if (!parser.eof()) {
    err.set(StatusCode::MalformedJson, "Unexpected trailing data after JSON value", parser.pos_);
    return StatusCode::MalformedJson;
  }
  return StatusCode::Ok;
}

void JsonParser::skipWhitespace() {
  while (!eof()) {
    u8 c = peek();
    if (c == ' ' || c == '\t' || c == '\n' || c == '\r') {
      ++pos_;
    } else {
      break;
    }
  }
}

StatusCode JsonParser::parseValue(JsonValue& out) {
  if (eof()) {
    err_.set(StatusCode::MalformedJson, "Unexpected end of JSON input", pos_);
    return StatusCode::MalformedJson;
  }

  u8 c = peek();
  if (c == '{') return parseObject(out);
  if (c == '[') return parseArray(out);
  if (c == '"') {
    out = JsonValue{};
    out.type = JsonType::String;
    return parseString(out.strVal);
  }
  if (c == 't') {
    StatusCode st = parseLiteral("true", 4);
    if (st != StatusCode::Ok) return st;
    out = JsonValue{};
    out.type = JsonType::Bool;
    out.boolVal = true;
    return StatusCode::Ok;
  }
  if (c == 'f') {
    StatusCode st = parseLiteral("false", 5);
    if (st != StatusCode::Ok) return st;
    out = JsonValue{};
    out.type = JsonType::Bool;
    out.boolVal = false;
    return StatusCode::Ok;
  }
  if (c == 'n') {
    StatusCode st = parseLiteral("null", 4);
    if (st != StatusCode::Ok) return st;
    out = JsonValue{};
    out.type = JsonType::Null;
    return StatusCode::Ok;
  }
  if (c == '-' || isDigit(c)) {
    out = JsonValue{};
    out.type = JsonType::Number;
    return parseNumber(out.numVal);
  }

  err_.set(StatusCode::MalformedJson, "Unexpected token in JSON", pos_);
  return StatusCode::MalformedJson;
}

StatusCode JsonParser::parseLiteral(const char* lit, u32 litLen) {
  if (pos_ + litLen > input_.len) {
    err_.set(StatusCode::MalformedJson, "Truncated JSON literal", pos_);
    return StatusCode::MalformedJson;
  }
  for (u32 i = 0; i < litLen; ++i) {
    if (input_.data[pos_ + i] != static_cast<u8>(lit[i])) {
      err_.set(StatusCode::MalformedJson, "Invalid JSON literal", pos_ + i);
      return StatusCode::MalformedJson;
    }
  }
  pos_ += litLen;
  return StatusCode::Ok;
}

StatusCode JsonParser::parseObject(JsonValue& out) {
  if (depth_ >= kMaxDepth) {
    err_.set(StatusCode::MaxDepthExceeded, "JSON maximum nesting depth exceeded", pos_);
    return StatusCode::MaxDepthExceeded;
  }
  ++depth_;
  ++pos_;  // consume '{'
  skipWhitespace();

  out = JsonValue{};
  out.type = JsonType::Object;

  if (!eof() && peek() == '}') {
    ++pos_;
    --depth_;
    return StatusCode::Ok;
  }

  struct MemberNode {
    JsonMember member;
    MemberNode* next;
  };
  MemberNode* head = nullptr;
  MemberNode* tail = nullptr;
  u32 count = 0;

  while (true) {
    skipWhitespace();
    if (eof() || peek() != '"') {
      err_.set(StatusCode::MalformedJson, "Expected object property key string", pos_);
      --depth_;
      return StatusCode::MalformedJson;
    }

    ByteSpan key;
    StatusCode st = parseString(key);
    if (st != StatusCode::Ok) {
      --depth_;
      return st;
    }

    skipWhitespace();
    if (eof() || peek() != ':') {
      err_.set(StatusCode::MalformedJson, "Expected ':' after object key", pos_);
      --depth_;
      return StatusCode::MalformedJson;
    }
    ++pos_;
    skipWhitespace();

    auto* val = arena_.allocArray<JsonValue>(1);
    auto* node = arena_.allocArray<MemberNode>(1);
    if (val == nullptr || node == nullptr) {
      err_.set(StatusCode::OutOfMemory, "Scratch arena exhausted parsing JSON object", pos_);
      --depth_;
      return StatusCode::OutOfMemory;
    }

    st = parseValue(*val);
    if (st != StatusCode::Ok) {
      --depth_;
      return st;
    }

    node->member.key = key;
    node->member.value = val;
    node->next = nullptr;
    if (tail == nullptr) {
      head = tail = node;
    } else {
      tail->next = node;
      tail = node;
    }
    ++count;

    skipWhitespace();
    if (eof()) {
      err_.set(StatusCode::MalformedJson, "Unterminated JSON object", pos_);
      --depth_;
      return StatusCode::MalformedJson;
    }
    u8 nextChar = peek();
    if (nextChar == '}') {
      ++pos_;
      break;
    }
    if (nextChar != ',') {
      err_.set(StatusCode::MalformedJson, "Expected ',' or '}' in JSON object", pos_);
      --depth_;
      return StatusCode::MalformedJson;
    }
    ++pos_;
  }

  auto* members = arena_.allocArray<JsonMember>(count);
  if (members == nullptr) {
    err_.set(StatusCode::OutOfMemory, "Scratch arena exhausted materializing object", pos_);
    --depth_;
    return StatusCode::OutOfMemory;
  }
  MemberNode* cur = head;
  for (u32 i = 0; i < count; ++i) {
    members[i] = cur->member;
    cur = cur->next;
  }
  out.members = members;
  out.count = count;
  --depth_;
  return StatusCode::Ok;
}

StatusCode JsonParser::parseArray(JsonValue& out) {
  if (depth_ >= kMaxDepth) {
    err_.set(StatusCode::MaxDepthExceeded, "JSON maximum nesting depth exceeded", pos_);
    return StatusCode::MaxDepthExceeded;
  }
  ++depth_;
  ++pos_;  // consume '['
  skipWhitespace();

  out = JsonValue{};
  out.type = JsonType::Array;

  if (!eof() && peek() == ']') {
    ++pos_;
    --depth_;
    return StatusCode::Ok;
  }

  struct ItemNode {
    JsonValue val;
    ItemNode* next;
  };
  ItemNode* head = nullptr;
  ItemNode* tail = nullptr;
  u32 count = 0;

  while (true) {
    skipWhitespace();
    auto* node = arena_.allocArray<ItemNode>(1);
    if (node == nullptr) {
      err_.set(StatusCode::OutOfMemory, "Scratch arena exhausted parsing JSON array", pos_);
      --depth_;
      return StatusCode::OutOfMemory;
    }
    StatusCode st = parseValue(node->val);
    if (st != StatusCode::Ok) {
      --depth_;
      return st;
    }
    node->next = nullptr;
    if (tail == nullptr) {
      head = tail = node;
    } else {
      tail->next = node;
      tail = node;
    }
    ++count;

    skipWhitespace();
    if (eof()) {
      err_.set(StatusCode::MalformedJson, "Unterminated JSON array", pos_);
      --depth_;
      return StatusCode::MalformedJson;
    }
    u8 nextChar = peek();
    if (nextChar == ']') {
      ++pos_;
      break;
    }
    if (nextChar != ',') {
      err_.set(StatusCode::MalformedJson, "Expected ',' or ']' in JSON array", pos_);
      --depth_;
      return StatusCode::MalformedJson;
    }
    ++pos_;
  }

  auto* items = arena_.allocArray<JsonValue>(count);
  if (items == nullptr) {
    err_.set(StatusCode::OutOfMemory, "Scratch arena exhausted materializing array", pos_);
    --depth_;
    return StatusCode::OutOfMemory;
  }
  ItemNode* cur = head;
  for (u32 i = 0; i < count; ++i) {
    items[i] = cur->val;
    cur = cur->next;
  }
  out.items = items;
  out.count = count;
  --depth_;
  return StatusCode::Ok;
}

StatusCode JsonParser::parseString(ByteSpan& out) {
  ++pos_;  // consume opening '"'
  u32 rawStart = pos_;
  bool hasEscapes = false;
  u32 decodedLen = 0;

  while (!eof()) {
    u8 c = peek();
    if (c == '"') {
      u32 rawEnd = pos_;
      ++pos_;  // consume closing '"'
      if (!hasEscapes) {
        out = ByteSpan{input_.data + rawStart, rawEnd - rawStart};
        return StatusCode::Ok;
      }
      if (decodedLen == 0) {
        out = ByteSpan{nullptr, 0};
        return StatusCode::Ok;
      }
      u8* buf = arena_.allocBytes(decodedLen, 1);
      if (buf == nullptr) {
        err_.set(StatusCode::OutOfMemory, "Scratch arena exhausted decoding string", rawStart);
        return StatusCode::OutOfMemory;
      }
      u32 wi = 0;
      for (u32 ri = rawStart; ri < rawEnd; ++ri) {
        u8 ch = input_.data[ri];
        if (ch != '\\') {
          buf[wi++] = ch;
          continue;
        }
        ++ri;
        u8 esc = input_.data[ri];
        switch (esc) {
          case '"': buf[wi++] = '"'; break;
          case '\\': buf[wi++] = '\\'; break;
          case '/': buf[wi++] = '/'; break;
          case 'b': buf[wi++] = '\b'; break;
          case 'f': buf[wi++] = '\f'; break;
          case 'n': buf[wi++] = '\n'; break;
          case 'r': buf[wi++] = '\r'; break;
          case 't': buf[wi++] = '\t'; break;
          case 'u': {
            u32 cp = static_cast<u32>((hexVal(input_.data[ri + 1]) << 12) |
                                      (hexVal(input_.data[ri + 2]) << 8) |
                                      (hexVal(input_.data[ri + 3]) << 4) |
                                      hexVal(input_.data[ri + 4]));
            ri += 4;
            if (cp < 0x80u) {
              buf[wi++] = static_cast<u8>(cp);
            } else if (cp < 0x800u) {
              buf[wi++] = static_cast<u8>(0xC0u | (cp >> 6));
              buf[wi++] = static_cast<u8>(0x80u | (cp & 0x3Fu));
            } else {
              buf[wi++] = static_cast<u8>(0xE0u | (cp >> 12));
              buf[wi++] = static_cast<u8>(0x80u | ((cp >> 6) & 0x3Fu));
              buf[wi++] = static_cast<u8>(0x80u | (cp & 0x3Fu));
            }
            break;
          }
          default: break;
        }
      }
      out = ByteSpan{buf, wi};
      return StatusCode::Ok;
    }

    if (c < 0x20) {
      err_.set(StatusCode::MalformedJson, "Unescaped control character in JSON string", pos_);
      return StatusCode::MalformedJson;
    }

    if (c == '\\') {
      hasEscapes = true;
      ++pos_;
      if (eof()) {
        err_.set(StatusCode::MalformedJson, "Unterminated escape in JSON string", pos_);
        return StatusCode::MalformedJson;
      }
      u8 esc = peek();
      if (esc == 'u') {
        if (pos_ + 4 >= input_.len) {
          err_.set(StatusCode::MalformedJson, "Truncated \\uXXXX escape", pos_);
          return StatusCode::MalformedJson;
        }
        for (u32 k = 1; k <= 4; ++k) {
          if (hexVal(input_.data[pos_ + k]) < 0) {
            err_.set(StatusCode::MalformedJson, "Invalid hex digit in \\uXXXX escape", pos_ + k);
            return StatusCode::MalformedJson;
          }
        }
        u32 cp = static_cast<u32>((hexVal(input_.data[pos_ + 1]) << 12) |
                                  (hexVal(input_.data[pos_ + 2]) << 8) |
                                  (hexVal(input_.data[pos_ + 3]) << 4) |
                                  hexVal(input_.data[pos_ + 4]));
        decodedLen += (cp < 0x80u) ? 1u : (cp < 0x800u ? 2u : 3u);
        pos_ += 5;
      } else if (esc == '"' || esc == '\\' || esc == '/' || esc == 'b' ||
                 esc == 'f' || esc == 'n' || esc == 'r' || esc == 't') {
        ++decodedLen;
        ++pos_;
      } else {
        err_.set(StatusCode::MalformedJson, "Invalid escape sequence in JSON string", pos_);
        return StatusCode::MalformedJson;
      }
    } else {
      ++decodedLen;
      ++pos_;
    }
  }

  err_.set(StatusCode::MalformedJson, "Unterminated JSON string", rawStart);
  return StatusCode::MalformedJson;
}

StatusCode JsonParser::parseNumber(f64& out) {
  u32 start = pos_;
  bool neg = false;
  if (!eof() && peek() == '-') {
    neg = true;
    ++pos_;
  }

  if (eof() || !isDigit(peek())) {
    err_.set(StatusCode::MalformedJson, "Invalid JSON number", start);
    return StatusCode::MalformedJson;
  }

  f64 val = 0.0;
  if (peek() == '0') {
    ++pos_;
    if (!eof() && isDigit(peek())) {
      err_.set(StatusCode::MalformedJson, "Leading zero in JSON number", pos_);
      return StatusCode::MalformedJson;
    }
  } else {
    while (!eof() && isDigit(peek())) {
      val = val * 10.0 + static_cast<f64>(peek() - '0');
      ++pos_;
    }
  }

  if (!eof() && peek() == '.') {
    ++pos_;
    if (eof() || !isDigit(peek())) {
      err_.set(StatusCode::MalformedJson, "Expected digits after decimal point", pos_);
      return StatusCode::MalformedJson;
    }
    f64 frac = 0.1;
    while (!eof() && isDigit(peek())) {
      val += static_cast<f64>(peek() - '0') * frac;
      frac *= 0.1;
      ++pos_;
    }
  }

  if (!eof() && (peek() == 'e' || peek() == 'E')) {
    ++pos_;
    bool expNeg = false;
    if (!eof() && (peek() == '+' || peek() == '-')) {
      expNeg = (peek() == '-');
      ++pos_;
    }
    if (eof() || !isDigit(peek())) {
      err_.set(StatusCode::MalformedJson, "Expected exponent digits", pos_);
      return StatusCode::MalformedJson;
    }
    i32 exp = 0;
    while (!eof() && isDigit(peek())) {
      if (exp < 1000) exp = exp * 10 + (peek() - '0');
      ++pos_;
    }
    f64 pow10 = 1.0;
    for (i32 i = 0; i < exp && i < 308; ++i) {
      pow10 *= 10.0;
    }
    if (expNeg) {
      val /= pow10;
    } else {
      val *= pow10;
    }
  }

  out = neg ? -val : val;
  return StatusCode::Ok;
}

// --- PayloadValidator ---

StatusCode PayloadValidator::validateJson(ByteSpan payload, u32 maxBytes, ScratchArena& arena, ErrorState& err) {
  err.clear();
  if (payload.empty()) {
    err.set(StatusCode::ValidationFailed, "Payload is empty", 0);
    return StatusCode::ValidationFailed;
  }
  if (maxBytes > 0 && payload.len > maxBytes) {
    err.set(StatusCode::ValidationFailed, "Payload exceeds max allowed bytes", payload.len);
    return StatusCode::ValidationFailed;
  }

  JsonValue root;
  return JsonParser::parse(payload, arena, root, err);
}

}  // namespace wasm_compute
