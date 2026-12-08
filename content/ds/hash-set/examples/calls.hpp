#pragma once

#include <hv/calls.hpp>

#include <optional>
#include <string_view>

namespace hv::hash_set_examples {

/// Runs the reader's calls, such as "s.insert(17); s.erase(7);", on an hv::unordered_set<int> s
/// made with a hint of 5 buckets, each call announced by a `call` event. Returns why it cannot
/// run instead, with the text to underline.
[[nodiscard]] std::optional<calls::error> run_calls(std::string_view program);

} // namespace hv::hash_set_examples
