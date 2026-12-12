#pragma once

#include <hv/calls.hpp>

#include <optional>
#include <string_view>

namespace hv::string_examples {

/// The text the page's string starts with: 11 chars, so four more fill the local buffer.
inline constexpr std::string_view start = "Hello, heap";

/// Runs the reader's calls, such as "s.push_back('!'); s[0] = 'J'; s.shrink_to_fit();", on
/// hv::string s = "Hello, heap", each call announced by a `call` event. Returns why it cannot run
/// instead, with the text to underline; pop_back on an empty string, or [] past the terminator,
/// stops the run there.
[[nodiscard]] std::optional<calls::error> run_calls(std::string_view program);

} // namespace hv::string_examples
