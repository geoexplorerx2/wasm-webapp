#pragma once

#include "json_parser.hpp"
#include "types.hpp"

namespace wasm_compute {

/**
 * Evaluates JSON AST filter/validation rules against a JSON context document.
 *
 * Supported ops: and, or, not, eq, neq, contains, starts_with, ends_with,
 * gt, gte, lt, lte, exists.
 * Unsupported ops (e.g. regex) return StatusCode::InvalidRule so the TS
 * adapter can fall back cleanly to JS evaluation.
 */
class RuleEvaluator {
public:
  static constexpr u32 kMaxRuleDepth = 16;

  static StatusCode evaluate(
      ByteSpan ruleJson,
      ByteSpan contextJson,
      ScratchArena& arena,
      bool& outMatched,
      ErrorState& err);

private:
  static StatusCode evalNode(
      const JsonValue& node,
      const JsonValue& ctx,
      u32 depth,
      bool& outMatched,
      ErrorState& err);

  static bool valuesEqual(const JsonValue* a, const JsonValue* b);
};

}  // namespace wasm_compute
