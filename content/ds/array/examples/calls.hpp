#pragma once

#include <hv/calls.hpp>

#include <cstddef>
#include <optional>
#include <string_view>

namespace hv::array_examples {

/// Elements in the page's array.
inline constexpr std::size_t size = 8;

/// Runs the reader's calls, such as "a[2] = 7; a.at(2); a.fill(0);", on
/// hv::array<int, size> a{}, each call announced by a `call` event. Returns why it cannot run
/// instead, with the text to underline; an index past the end stops the run there.
[[nodiscard]] std::optional<calls::error> run_calls(std::string_view program);

} // namespace hv::array_examples
