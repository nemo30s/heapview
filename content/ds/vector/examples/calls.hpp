#pragma once

#include <hv/calls.hpp>

#include <optional>
#include <string_view>

namespace hv::vector_examples {

/// Runs the reader's calls, such as "v.push_back(3); v.pop_back();", on an empty
/// hv::vector<int> v, each call announced by a `call` event. Returns why it cannot run instead,
/// with the text to underline; pop_back on an empty vector stops the run there.
[[nodiscard]] std::optional<calls::error> run_calls(std::string_view program);

} // namespace hv::vector_examples
