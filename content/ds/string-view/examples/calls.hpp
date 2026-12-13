#pragma once

#include <hv/calls.hpp>

#include <optional>
#include <string_view>

namespace hv::string_view_examples {

/// The text the page's string starts with: 16 chars, one more than fit inside the object, so they
/// start in a heap block of capacity 16 that the next char outgrows.
inline constexpr std::string_view start = "Hello, heapview!";

/// Runs the reader's calls, such as "sv.remove_prefix(7); s[7] = 'H'; sv[0];", on
/// hv::string s = "Hello, heapview!" and hv::string_view sv = s, each call announced by a `call`
/// event. Returns why it cannot run instead, with the text to underline: reading through sv
/// after s has moved its chars, sv[i] past its end, or narrowing sv past its size, stops the run
/// there, and so does what stops the string's own runner.
[[nodiscard]] std::optional<calls::error> run_calls(std::string_view program);

} // namespace hv::string_view_examples
