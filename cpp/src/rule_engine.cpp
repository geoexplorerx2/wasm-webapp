#include "include/rule_engine.hpp"

namespace wasm_compute {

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

  // Leaf operators read `field` from `ctx`.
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

}  // namespace wasm_compute
