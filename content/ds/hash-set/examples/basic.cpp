#include "content/ds/hash-set/examples/basic.hpp"

#include "content/ds/hash-set/impl.hpp"

namespace hv::hash_set_examples {

void insert_all(std::span<const int> keys) {
    hv::unordered_set<int> s(5);
    for (const int key : keys) {
        s.insert(key);
    }
}

} // namespace hv::hash_set_examples
