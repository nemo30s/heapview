#pragma once

#include <span>

namespace hv::vector_examples {

/// Pushes each value onto an empty hv::vector<int>: the trace behind the vector page.
void push_back_all(std::span<const int> values);

} // namespace hv::vector_examples
