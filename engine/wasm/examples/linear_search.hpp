#pragma once

/// @file
/// The first example compiled to WebAssembly: a linear search that records one compare per element.

#include <cstdint>
#include <optional>
#include <span>
#include <string_view>
#include <vector>

namespace hv::examples {

/// Parses integers separated by commas and/or whitespace, such as "4, 8, 15". Returns nothing on
/// any other text or on a value outside ±(2^53 − 1), the range a trace can hold.
[[nodiscard]] std::optional<std::vector<std::int64_t>> parse_integers(std::string_view text);

/// Index of the first element equal to `target`, or -1. Emits a `compare` event per element it
/// looks at and a `return` event with the result.
std::int64_t linear_search(std::span<const std::int64_t> values, std::int64_t target);

} // namespace hv::examples
