#pragma once

#include <hv/calls.hpp>

#include <cstddef>
#include <optional>
#include <string_view>

namespace hv::ring_buffer_examples {

/// Cells in the page's ring buffer.
inline constexpr std::size_t capacity = 8;

/// Runs the reader's calls, such as "q.push(3); q.pop();", on an empty
/// hv::ring_buffer<int, capacity> q, each call announced by a `call` event. Returns why it cannot
/// run instead, with the text to underline; a push onto a full buffer or a pop from an empty one
/// stops the run there.
[[nodiscard]] std::optional<calls::error> run_calls(std::string_view program);

} // namespace hv::ring_buffer_examples
