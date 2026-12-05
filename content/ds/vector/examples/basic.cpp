#include "content/ds/vector/examples/basic.hpp"

#include "content/ds/vector/impl.hpp"

namespace hv::vector_examples {

void push_back_all(std::span<const int> values) {
    hv::vector<int> v;
    for (const int x : values) {
        v.push_back(x);
    }
}

} // namespace hv::vector_examples
