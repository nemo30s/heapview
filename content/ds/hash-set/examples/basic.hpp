#pragma once

#include <span>

namespace hv::hash_set_examples {

/// Inserts each key into an hv::unordered_set<int> made with a hint of 5 buckets: the trace
/// behind the hash set page. Five buckets make a collision likely and the sixth key rehash.
void insert_all(std::span<const int> keys);

} // namespace hv::hash_set_examples
