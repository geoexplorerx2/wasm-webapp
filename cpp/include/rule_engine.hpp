#pragma once

#include "json_parser.hpp"
#include "types.hpp"

namespace wasm_compute {

/**
 * Bounded regex matcher (no heap allocation, strict step budget to prevent ReDoS).
 * Supports: ^, $, ., *, +, ?, [...], [^...], \d, \w, \s, and \ escapes.
 * Unsupported constructs (e.g. alternation '|', groups '()') return InvalidRule
 * so the TS adapter can fall back cleanly to JS RegExp.
 */
class BoundedRegex {
public:
  static constexpr u32 kMaxPatternLen = 256;
  static constexpr u32 kMaxSteps = 4096;
  static constexpr u32 kMaxDepth = 32;

  static StatusCode match(ByteSpan pattern, ByteSpan text, bool& outMatched, ErrorState& err);
};

/**
 * Evaluates JSON AST filter/validation rules against a JSON context document.
 *
 * Supported ops: and, or, not, eq, neq, in, not_in, contains, starts_with,
 * ends_with, gt, gte, lt, lte, exists, regex (bounded).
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

/**
 * Applies declarative JSON AST transform rules (pick, omit, set, merge,
 * rename, pipeline) to a JSON payload and serializes the result.
 */
class RuleTransformer {
public:
  static constexpr u32 kMaxTransformDepth = 16;

  static StatusCode transform(
      ByteSpan ruleJson,
      ByteSpan payloadJson,
      ScratchArena& arena,
      u8* outBuf,
      u32 outMaxLen,
      u32& outLen,
      ErrorState& err);

private:
  static StatusCode applyNode(
      const JsonValue& rule,
      const JsonValue& payload,
      ScratchArena& arena,
      u32 depth,
      JsonValue& outVal,
      ErrorState& err);
};

}  // namespace wasm_compute
