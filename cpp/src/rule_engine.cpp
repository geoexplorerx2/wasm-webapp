#include "include/rule_engine.hpp"

namespace wasm_compute {

namespace {

inline bool isDigitChar(u8 c) { return c >= '0' && c <= '9'; }
inline bool isWordChar(u8 c) {
  return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || isDigitChar(c) || c == '_';
}
inline bool isSpaceChar(u8 c) {
  return c == ' ' || c == '\t' || c == '\n' || c == '\r' || c == '\f' || c == '\v';
}

bool matchAtom(ByteSpan pat, u32& patIdx, u8 ch, bool& outOk, bool& outSupported) {
  outSupported = true;
  outOk = false;
  if (patIdx >= pat.len) return false;

  u8 p = pat.data[patIdx];
  if (p == '(' || p == ')' || p == '|' || p == '{') {
    outSupported = false;
    return false;
  }

  if (p == '.') {
    ++patIdx;
    outOk = (ch != '\n');
    return true;
  }

  if (p == '\\') {
    ++patIdx;
    if (patIdx >= pat.len) {
      outSupported = false;
      return false;
    }
    u8 esc = pat.data[patIdx++];
    if (esc == 'd') outOk = isDigitChar(ch);
    else if (esc == 'w') outOk = isWordChar(ch);
    else if (esc == 's') outOk = isSpaceChar(ch);
    else if (esc == 'D') outOk = !isDigitChar(ch);
    else if (esc == 'W') outOk = !isWordChar(ch);
    else if (esc == 'S') outOk = !isSpaceChar(ch);
    else outOk = (ch == esc);
    return true;
  }

  if (p == '[') {
    ++patIdx;
    bool negate = false;
    if (patIdx < pat.len && pat.data[patIdx] == '^') {
      negate = true;
      ++patIdx;
    }
    bool found = false;
    bool first = true;
    while (patIdx < pat.len) {
      u8 c = pat.data[patIdx];
      if (c == ']' && !first) {
        ++patIdx;
        outOk = negate ? !found : found;
        return true;
      }
      first = false;
      u8 startChar = c;
      ++patIdx;
      if (startChar == '\\' && patIdx < pat.len) {
        startChar = pat.data[patIdx++];
      }
      if (patIdx + 1 < pat.len && pat.data[patIdx] == '-' && pat.data[patIdx + 1] != ']') {
        ++patIdx;  // '-'
        u8 endChar = pat.data[patIdx++];
        if (endChar == '\\' && patIdx < pat.len) {
          endChar = pat.data[patIdx++];
        }
        if (ch >= startChar && ch <= endChar) found = true;
      } else {
        if (ch == startChar) found = true;
      }
    }
    outSupported = false;  // Unterminated '['
    return false;
  }

  ++patIdx;
  outOk = (ch == p);
  return true;
}

bool matchHere(
    ByteSpan pat,
    u32 patIdx,
    ByteSpan text,
    u32 textIdx,
    u32& stepsLeft,
    u32 depth,
    bool& outSupported) {
  if (stepsLeft == 0 || depth >= BoundedRegex::kMaxDepth) {
    outSupported = false;
    return false;
  }
  --stepsLeft;

  if (patIdx >= pat.len) return true;

  if (pat.data[patIdx] == '$' && patIdx + 1 == pat.len) {
    return textIdx == text.len;
  }

  if (pat.data[patIdx] == '(' || pat.data[patIdx] == ')' || pat.data[patIdx] == '|') {
    outSupported = false;
    return false;
  }

  u32 nextPat = patIdx;
  bool dummyOk = false;
  // Advance past one atom to inspect quantifier.
  if (!matchAtom(pat, nextPat, 0, dummyOk, outSupported)) {
    return false;
  }

  if (nextPat < pat.len) {
    u8 q = pat.data[nextPat];
    if (q == '{') {
      outSupported = false;
      return false;
    }
    if (q == '*' || q == '+' || q == '?') {
      u32 afterQuant = nextPat + 1;
      // Non-greedy modifier not supported -> fallback.
      if (afterQuant < pat.len && pat.data[afterQuant] == '?') {
        outSupported = false;
        return false;
      }
      if (q == '?') {
        if (textIdx < text.len) {
          u32 tmp = patIdx;
          bool atomOk = false;
          matchAtom(pat, tmp, text.data[textIdx], atomOk, outSupported);
          if (!outSupported) return false;
          if (atomOk && matchHere(pat, afterQuant, text, textIdx + 1, stepsLeft, depth + 1, outSupported)) {
            return true;
          }
          if (!outSupported) return false;
        }
        return matchHere(pat, afterQuant, text, textIdx, stepsLeft, depth + 1, outSupported);
      }

      // '*' or '+': consume minimum (0 for *, 1 for +) then try greedy/backtrack.
      u32 minCount = (q == '+') ? 1 : 0;
      u32 cur = textIdx;
      u32 matched = 0;
      while (cur < text.len) {
        u32 tmp = patIdx;
        bool atomOk = false;
        matchAtom(pat, tmp, text.data[cur], atomOk, outSupported);
        if (!outSupported) return false;
        if (!atomOk) break;
        ++cur;
        ++matched;
      }
      if (matched < minCount) return false;
      while (cur >= textIdx + minCount) {
        if (matchHere(pat, afterQuant, text, cur, stepsLeft, depth + 1, outSupported)) {
          return true;
        }
        if (!outSupported) return false;
        if (cur == textIdx + minCount) break;
        --cur;
      }
      return false;
    }
  }

  if (textIdx < text.len) {
    u32 tmp = patIdx;
    bool atomOk = false;
    matchAtom(pat, tmp, text.data[textIdx], atomOk, outSupported);
    if (!outSupported) return false;
    if (atomOk) {
      return matchHere(pat, nextPat, text, textIdx + 1, stepsLeft, depth + 1, outSupported);
    }
  }
  return false;
}

class JsonWriter {
public:
  JsonWriter(u8* buf, u32 maxLen) : buf_(buf), max_(maxLen), pos_(0), overflow_(false) {}

  bool writeValue(const JsonValue& v) {
    switch (v.type) {
      case JsonType::Null:
        return writeLit("null", 4);
      case JsonType::Bool:
        return v.boolVal ? writeLit("true", 4) : writeLit("false", 5);
      case JsonType::Number:
        return writeNumber(v.numVal);
      case JsonType::String:
        return writeString(v.strVal);
      case JsonType::Array: {
        if (!writeByte('[')) return false;
        for (u32 i = 0; i < v.count; ++i) {
          if (i > 0 && !writeByte(',')) return false;
          if (!writeValue(v.items[i])) return false;
        }
        return writeByte(']');
      }
      case JsonType::Object: {
        if (!writeByte('{')) return false;
        for (u32 i = 0; i < v.count; ++i) {
          if (i > 0 && !writeByte(',')) return false;
          if (!writeString(v.members[i].key)) return false;
          if (!writeByte(':')) return false;
          if (v.members[i].value == nullptr) {
            if (!writeLit("null", 4)) return false;
          } else {
            if (!writeValue(*v.members[i].value)) return false;
          }
        }
        return writeByte('}');
      }
    }
    return false;
  }

  u32 length() const { return pos_; }
  bool overflow() const { return overflow_; }

private:
  bool writeByte(u8 b) {
    if (pos_ >= max_) {
      overflow_ = true;
      return false;
    }
    buf_[pos_++] = b;
    return true;
  }

  bool writeLit(const char* s, u32 len) {
    if (pos_ + len > max_) {
      overflow_ = true;
      return false;
    }
    for (u32 i = 0; i < len; ++i) {
      buf_[pos_ + i] = static_cast<u8>(s[i]);
    }
    pos_ += len;
    return true;
  }

  bool writeString(ByteSpan s) {
    if (!writeByte('"')) return false;
    static const char hex[] = "0123456789abcdef";
    for (u32 i = 0; i < s.len; ++i) {
      u8 c = s.data[i];
      if (c == '"') { if (!writeLit("\\\"", 2)) return false; }
      else if (c == '\\') { if (!writeLit("\\\\", 2)) return false; }
      else if (c == '\b') { if (!writeLit("\\b", 2)) return false; }
      else if (c == '\f') { if (!writeLit("\\f", 2)) return false; }
      else if (c == '\n') { if (!writeLit("\\n", 2)) return false; }
      else if (c == '\r') { if (!writeLit("\\r", 2)) return false; }
      else if (c == '\t') { if (!writeLit("\\t", 2)) return false; }
      else if (c < 0x20) {
        char esc[6] = {'\\', 'u', '0', '0', hex[(c >> 4) & 0xf], hex[c & 0xf]};
        if (!writeLit(esc, 6)) return false;
      } else {
        if (!writeByte(c)) return false;
      }
    }
    return writeByte('"');
  }

  bool writeU64(u64 val) {
    if (val == 0) return writeByte('0');
    u8 tmp[24];
    u32 n = 0;
    while (val > 0) {
      tmp[n++] = static_cast<u8>('0' + (val % 10));
      val /= 10;
    }
    while (n > 0) {
      if (!writeByte(tmp[--n])) return false;
    }
    return true;
  }

  bool writeNumber(f64 v) {
    // Handle NaN / Inf as null per JSON spec.
    if (v != v || v > 1e308 || v < -1e308) {
      return writeLit("null", 4);
    }
    if (v < 0.0) {
      if (!writeByte('-')) return false;
      v = -v;
    }
    if (v == 0.0) return writeByte('0');

    if (v <= 9007199254740991.0) {
      u64 intPart = static_cast<u64>(v);
      f64 frac = v - static_cast<f64>(intPart);
      if (frac == 0.0) {
        return writeU64(intPart);
      }
      if (!writeU64(intPart)) return false;
      if (!writeByte('.')) return false;
      // Up to 6 fractional digits, trimming trailing zeros.
      u64 scaled = static_cast<u64>(frac * 1000000.0 + 0.5);
      if (scaled >= 1000000ULL) scaled = 999999ULL;
      u8 fracBuf[6];
      for (int i = 5; i >= 0; --i) {
        fracBuf[i] = static_cast<u8>('0' + (scaled % 10));
        scaled /= 10;
      }
      u32 len = 6;
      while (len > 1 && fracBuf[len - 1] == '0') --len;
      for (u32 i = 0; i < len; ++i) {
        if (!writeByte(fracBuf[i])) return false;
      }
      return true;
    }
    return writeLit("null", 4);
  }

  u8* buf_;
  u32 max_;
  u32 pos_;
  bool overflow_;
};

}  // namespace

StatusCode BoundedRegex::match(ByteSpan pattern, ByteSpan text, bool& outMatched, ErrorState& err) {
  outMatched = false;
  if (pattern.len > kMaxPatternLen) {
    err.set(StatusCode::InvalidRule, "Regex pattern exceeds max length", pattern.len);
    return StatusCode::InvalidRule;
  }

  u32 stepsLeft = kMaxSteps;
  bool supported = true;

  if (pattern.len > 0 && pattern.data[0] == '^') {
    ByteSpan sub{pattern.data + 1, pattern.len - 1};
    bool ok = matchHere(sub, 0, text, 0, stepsLeft, 0, supported);
    if (!supported) {
      err.set(StatusCode::InvalidRule, "Regex requires JS fallback", 0);
      return StatusCode::InvalidRule;
    }
    outMatched = ok;
    return StatusCode::Ok;
  }

  for (u32 start = 0; start <= text.len; ++start) {
    bool ok = matchHere(pattern, 0, text, start, stepsLeft, 0, supported);
    if (!supported) {
      err.set(StatusCode::InvalidRule, "Regex requires JS fallback", start);
      return StatusCode::InvalidRule;
    }
    if (ok) {
      outMatched = true;
      return StatusCode::Ok;
    }
  }
  return StatusCode::Ok;
}

StatusCode RuleEvaluator::evaluate(
    ByteSpan ruleJson,
    ByteSpan contextJson,
    ScratchArena& arena,
    bool& outMatched,
    ErrorState& err) {
  outMatched = false;
  err.clear();

  JsonValue ruleRoot;
  StatusCode st = JsonParser::parse(ruleJson, arena, ruleRoot, err);
  if (st != StatusCode::Ok) return st;

  if (ruleRoot.type != JsonType::Object) {
    err.set(StatusCode::InvalidRule, "Rule root must be a JSON object", 0);
    return StatusCode::InvalidRule;
  }

  JsonValue ctxRoot;
  st = JsonParser::parse(contextJson, arena, ctxRoot, err);
  if (st != StatusCode::Ok) return st;

  if (ctxRoot.type != JsonType::Object) {
    err.set(StatusCode::InvalidArgument, "Context root must be a JSON object", 0);
    return StatusCode::InvalidArgument;
  }

  return evalNode(ruleRoot, ctxRoot, 0, outMatched, err);
}

bool RuleEvaluator::valuesEqual(const JsonValue* a, const JsonValue* b) {
  if (a == nullptr || b == nullptr) return a == b;
  if (a->type != b->type) return false;
  switch (a->type) {
    case JsonType::Null: return true;
    case JsonType::Bool: return a->boolVal == b->boolVal;
    case JsonType::Number: return a->numVal == b->numVal;
    case JsonType::String: return a->strVal.equals(b->strVal);
    default: return false;
  }
}

StatusCode RuleEvaluator::evalNode(
    const JsonValue& node,
    const JsonValue& ctx,
    u32 depth,
    bool& outMatched,
    ErrorState& err) {
  if (depth >= kMaxRuleDepth) {
    err.set(StatusCode::MaxDepthExceeded, "Rule AST max depth exceeded", depth);
    return StatusCode::MaxDepthExceeded;
  }
  if (node.type != JsonType::Object) {
    err.set(StatusCode::InvalidRule, "Rule node must be an object", depth);
    return StatusCode::InvalidRule;
  }

  const JsonValue* opVal = node.getProperty(ByteSpan{reinterpret_cast<const u8*>("op"), 2});
  if (opVal == nullptr || opVal->type != JsonType::String) {
    err.set(StatusCode::InvalidRule, "Rule node missing string 'op'", depth);
    return StatusCode::InvalidRule;
  }

  const ByteSpan op = opVal->strVal;

  if (op.equalsLiteral("and")) {
    const JsonValue* operands = node.getProperty(ByteSpan{reinterpret_cast<const u8*>("operands"), 8});
    if (operands == nullptr || operands->type != JsonType::Array) {
      outMatched = true;
      return StatusCode::Ok;
    }
    for (u32 i = 0; i < operands->count; ++i) {
      bool sub = false;
      StatusCode st = evalNode(operands->items[i], ctx, depth + 1, sub, err);
      if (st != StatusCode::Ok) return st;
      if (!sub) {
        outMatched = false;
        return StatusCode::Ok;
      }
    }
    outMatched = true;
    return StatusCode::Ok;
  }

  if (op.equalsLiteral("or")) {
    const JsonValue* operands = node.getProperty(ByteSpan{reinterpret_cast<const u8*>("operands"), 8});
    if (operands == nullptr || operands->type != JsonType::Array) {
      outMatched = false;
      return StatusCode::Ok;
    }
    for (u32 i = 0; i < operands->count; ++i) {
      bool sub = false;
      StatusCode st = evalNode(operands->items[i], ctx, depth + 1, sub, err);
      if (st != StatusCode::Ok) return st;
      if (sub) {
        outMatched = true;
        return StatusCode::Ok;
      }
    }
    outMatched = false;
    return StatusCode::Ok;
  }

  if (op.equalsLiteral("not")) {
    const JsonValue* operand = node.getProperty(ByteSpan{reinterpret_cast<const u8*>("operand"), 7});
    if (operand == nullptr) {
      err.set(StatusCode::InvalidRule, "'not' rule missing 'operand'", depth);
      return StatusCode::InvalidRule;
    }
    bool sub = false;
    StatusCode st = evalNode(*operand, ctx, depth + 1, sub, err);
    if (st != StatusCode::Ok) return st;
    outMatched = !sub;
    return StatusCode::Ok;
  }

  const JsonValue* fieldVal = node.getProperty(ByteSpan{reinterpret_cast<const u8*>("field"), 5});
  const JsonValue* actual = (fieldVal != nullptr && fieldVal->type == JsonType::String)
                                ? ctx.findPath(fieldVal->strVal)
                                : nullptr;

  if (op.equalsLiteral("exists")) {
    outMatched = (actual != nullptr);
    return StatusCode::Ok;
  }

  const JsonValue* expected = node.getProperty(ByteSpan{reinterpret_cast<const u8*>("value"), 5});

  if (op.equalsLiteral("eq")) {
    outMatched = valuesEqual(actual, expected);
    return StatusCode::Ok;
  }

  if (op.equalsLiteral("neq")) {
    outMatched = !valuesEqual(actual, expected);
    return StatusCode::Ok;
  }

  if (op.equalsLiteral("in") || op.equalsLiteral("not_in")) {
    bool found = false;
    if (actual != nullptr && expected != nullptr && expected->type == JsonType::Array) {
      for (u32 i = 0; i < expected->count; ++i) {
        if (valuesEqual(actual, &expected->items[i])) {
          found = true;
          break;
        }
      }
    }
    outMatched = op.equalsLiteral("in") ? found : !found;
    return StatusCode::Ok;
  }

  if (op.equalsLiteral("contains")) {
    if (actual == nullptr || expected == nullptr ||
        actual->type != JsonType::String || expected->type != JsonType::String) {
      outMatched = false;
      return StatusCode::Ok;
    }
    outMatched = actual->strVal.contains(expected->strVal);
    return StatusCode::Ok;
  }

  if (op.equalsLiteral("starts_with")) {
    if (actual == nullptr || expected == nullptr ||
        actual->type != JsonType::String || expected->type != JsonType::String ||
        expected->strVal.len > actual->strVal.len) {
      outMatched = false;
      return StatusCode::Ok;
    }
    outMatched = actual->strVal.slice(0, expected->strVal.len).equals(expected->strVal);
    return StatusCode::Ok;
  }

  if (op.equalsLiteral("ends_with")) {
    if (actual == nullptr || expected == nullptr ||
        actual->type != JsonType::String || expected->type != JsonType::String ||
        expected->strVal.len > actual->strVal.len) {
      outMatched = false;
      return StatusCode::Ok;
    }
    u32 offset = actual->strVal.len - expected->strVal.len;
    outMatched = actual->strVal.slice(offset, expected->strVal.len).equals(expected->strVal);
    return StatusCode::Ok;
  }

  if (op.equalsLiteral("regex")) {
    if (actual == nullptr || expected == nullptr ||
        actual->type != JsonType::String || expected->type != JsonType::String) {
      outMatched = false;
      return StatusCode::Ok;
    }
    return BoundedRegex::match(expected->strVal, actual->strVal, outMatched, err);
  }

  if (op.equalsLiteral("gt") || op.equalsLiteral("gte") ||
      op.equalsLiteral("lt") || op.equalsLiteral("lte")) {
    if (actual == nullptr || expected == nullptr ||
        actual->type != JsonType::Number || expected->type != JsonType::Number) {
      outMatched = false;
      return StatusCode::Ok;
    }
    if (op.equalsLiteral("gt")) outMatched = actual->numVal > expected->numVal;
    else if (op.equalsLiteral("gte")) outMatched = actual->numVal >= expected->numVal;
    else if (op.equalsLiteral("lt")) outMatched = actual->numVal < expected->numVal;
    else outMatched = actual->numVal <= expected->numVal;
    return StatusCode::Ok;
  }

  err.set(StatusCode::InvalidRule, "Unsupported rule operator", depth);
  return StatusCode::InvalidRule;
}

StatusCode RuleTransformer::transform(
    ByteSpan ruleJson,
    ByteSpan payloadJson,
    ScratchArena& arena,
    u8* outBuf,
    u32 outMaxLen,
    u32& outLen,
    ErrorState& err) {
  outLen = 0;
  err.clear();
  if (outBuf == nullptr && outMaxLen > 0) {
    err.set(StatusCode::InvalidArgument, "Null output buffer", 0);
    return StatusCode::InvalidArgument;
  }

  JsonValue ruleRoot;
  StatusCode st = JsonParser::parse(ruleJson, arena, ruleRoot, err);
  if (st != StatusCode::Ok) return st;

  JsonValue payloadRoot;
  st = JsonParser::parse(payloadJson, arena, payloadRoot, err);
  if (st != StatusCode::Ok) return st;

  JsonValue transformed;
  if (payloadRoot.type != JsonType::Object || ruleRoot.type != JsonType::Object) {
    transformed = payloadRoot;
  } else {
    st = applyNode(ruleRoot, payloadRoot, arena, 0, transformed, err);
    if (st != StatusCode::Ok) return st;
  }

  JsonWriter writer(outBuf, outMaxLen);
  if (!writer.writeValue(transformed)) {
    if (writer.overflow()) {
      err.set(StatusCode::BufferTooSmall, "Transformed JSON exceeds output buffer", writer.length());
      return StatusCode::BufferTooSmall;
    }
    err.set(StatusCode::InvalidArgument, "Failed to serialize transformed JSON", 0);
    return StatusCode::InvalidArgument;
  }
  outLen = writer.length();
  return StatusCode::Ok;
}

StatusCode RuleTransformer::applyNode(
    const JsonValue& rule,
    const JsonValue& payload,
    ScratchArena& arena,
    u32 depth,
    JsonValue& outVal,
    ErrorState& err) {
  if (depth >= kMaxTransformDepth) {
    err.set(StatusCode::MaxDepthExceeded, "Transform pipeline depth exceeded", depth);
    return StatusCode::MaxDepthExceeded;
  }
  if (payload.type != JsonType::Object || rule.type != JsonType::Object) {
    outVal = payload;
    return StatusCode::Ok;
  }

  const JsonValue* opVal = rule.getProperty(ByteSpan{reinterpret_cast<const u8*>("op"), 2});
  if (opVal == nullptr || opVal->type != JsonType::String) {
    err.set(StatusCode::InvalidRule, "Transform rule missing string 'op'", depth);
    return StatusCode::InvalidRule;
  }
  const ByteSpan op = opVal->strVal;

  if (op.equalsLiteral("pipeline")) {
    const JsonValue* steps = rule.getProperty(ByteSpan{reinterpret_cast<const u8*>("steps"), 5});
    outVal = payload;
    if (steps == nullptr || steps->type != JsonType::Array) return StatusCode::Ok;
    for (u32 i = 0; i < steps->count; ++i) {
      JsonValue next;
      StatusCode st = applyNode(steps->items[i], outVal, arena, depth + 1, next, err);
      if (st != StatusCode::Ok) return st;
      outVal = next;
    }
    return StatusCode::Ok;
  }

  if (op.equalsLiteral("pick")) {
    const JsonValue* fields = rule.getProperty(ByteSpan{reinterpret_cast<const u8*>("fields"), 6});
    outVal = JsonValue{};
    outVal.type = JsonType::Object;
    if (fields == nullptr || fields->type != JsonType::Array || fields->count == 0) {
      return StatusCode::Ok;
    }
    JsonMember* members = arena.allocArray<JsonMember>(fields->count);
    if (members == nullptr) {
      err.set(StatusCode::OutOfMemory, "Scratch arena exhausted in pick", depth);
      return StatusCode::OutOfMemory;
    }
    u32 outCount = 0;
    for (u32 i = 0; i < fields->count; ++i) {
      if (fields->items[i].type != JsonType::String) continue;
      const JsonValue* found = payload.getProperty(fields->items[i].strVal);
      if (found != nullptr) {
        members[outCount].key = fields->items[i].strVal;
        members[outCount].value = const_cast<JsonValue*>(found);
        ++outCount;
      }
    }
    outVal.members = members;
    outVal.count = outCount;
    return StatusCode::Ok;
  }

  if (op.equalsLiteral("omit")) {
    const JsonValue* fields = rule.getProperty(ByteSpan{reinterpret_cast<const u8*>("fields"), 6});
    outVal = JsonValue{};
    outVal.type = JsonType::Object;
    if (payload.count == 0) return StatusCode::Ok;
    JsonMember* members = arena.allocArray<JsonMember>(payload.count);
    if (members == nullptr) {
      err.set(StatusCode::OutOfMemory, "Scratch arena exhausted in omit", depth);
      return StatusCode::OutOfMemory;
    }
    u32 outCount = 0;
    for (u32 i = 0; i < payload.count; ++i) {
      bool omitted = false;
      if (fields != nullptr && fields->type == JsonType::Array) {
        for (u32 j = 0; j < fields->count; ++j) {
          if (fields->items[j].type == JsonType::String &&
              payload.members[i].key.equals(fields->items[j].strVal)) {
            omitted = true;
            break;
          }
        }
      }
      if (!omitted) {
        members[outCount++] = payload.members[i];
      }
    }
    outVal.members = members;
    outVal.count = outCount;
    return StatusCode::Ok;
  }

  if (op.equalsLiteral("set") || op.equalsLiteral("merge")) {
    const JsonValue* values = rule.getProperty(ByteSpan{reinterpret_cast<const u8*>("values"), 6});
    if (values == nullptr || values->type != JsonType::Object) {
      outVal = payload;
      return StatusCode::Ok;
    }
    u32 cap = payload.count + values->count;
    outVal = JsonValue{};
    outVal.type = JsonType::Object;
    if (cap == 0) return StatusCode::Ok;
    JsonMember* members = arena.allocArray<JsonMember>(cap);
    if (members == nullptr) {
      err.set(StatusCode::OutOfMemory, "Scratch arena exhausted in merge", depth);
      return StatusCode::OutOfMemory;
    }
    u32 outCount = 0;
    for (u32 i = 0; i < payload.count; ++i) {
      const JsonValue* overrideVal = values->getProperty(payload.members[i].key);
      members[outCount].key = payload.members[i].key;
      members[outCount].value = overrideVal ? const_cast<JsonValue*>(overrideVal) : payload.members[i].value;
      ++outCount;
    }
    for (u32 j = 0; j < values->count; ++j) {
      if (payload.getProperty(values->members[j].key) == nullptr) {
        members[outCount++] = values->members[j];
      }
    }
    outVal.members = members;
    outVal.count = outCount;
    return StatusCode::Ok;
  }

  if (op.equalsLiteral("rename")) {
    const JsonValue* mapping = rule.getProperty(ByteSpan{reinterpret_cast<const u8*>("mapping"), 7});
    if (mapping == nullptr || mapping->type != JsonType::Object || payload.count == 0) {
      outVal = payload;
      return StatusCode::Ok;
    }
    outVal = JsonValue{};
    outVal.type = JsonType::Object;
    JsonMember* members = arena.allocArray<JsonMember>(payload.count);
    if (members == nullptr) {
      err.set(StatusCode::OutOfMemory, "Scratch arena exhausted in rename", depth);
      return StatusCode::OutOfMemory;
    }
    for (u32 i = 0; i < payload.count; ++i) {
      const JsonValue* newKey = mapping->getProperty(payload.members[i].key);
      members[i].key = (newKey != nullptr && newKey->type == JsonType::String)
                           ? newKey->strVal
                           : payload.members[i].key;
      members[i].value = payload.members[i].value;
    }
    outVal.members = members;
    outVal.count = payload.count;
    return StatusCode::Ok;
  }

  err.set(StatusCode::InvalidRule, "Unsupported transform operator", depth);
  return StatusCode::InvalidRule;
}

}  // namespace wasm_compute
