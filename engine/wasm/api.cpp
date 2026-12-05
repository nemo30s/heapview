#include "content/ds/hash-set/examples/basic.hpp"
#include "content/ds/vector/examples/basic.hpp"
#include "examples/linear_search.hpp"

#include <hv/trace.hpp>

#include <algorithm>
#include <cstdint>
#include <limits>
#include <optional>
#include <string>
#include <vector>

// The C interface JavaScript calls through ccall. Each function returns the run's trace as JSON,
// or null for input it cannot parse. The text stays valid until the next call.
namespace {

std::string& last_trace() {
    static std::string json;
    return json;
}

// Integers that fit in an int, the element type the topic examples use.
std::optional<std::vector<int>> parse_ints(const char* text) {
    const auto parsed = hv::examples::parse_integers(text);
    if (!parsed || !std::ranges::all_of(*parsed, [](std::int64_t v) {
            return v >= std::numeric_limits<int>::min() && v <= std::numeric_limits<int>::max();
        })) {
        return std::nullopt;
    }
    return std::vector<int>(parsed->begin(), parsed->end());
}

} // namespace

extern "C" const char* hv_linear_search(const char* values, const char* target) {
    const auto parsed_values = hv::examples::parse_integers(values);
    const auto parsed_target = hv::examples::parse_integers(target);
    if (!parsed_values || !parsed_target || parsed_target->size() != 1) {
        return nullptr;
    }
    const hv::trace::session session;
    hv::examples::linear_search(*parsed_values, parsed_target->front());
    last_trace() = session.json();
    return last_trace().c_str();
}

extern "C" const char* hv_vector_push_back(const char* values) {
    const auto ints = parse_ints(values);
    if (!ints) {
        return nullptr;
    }
    const hv::trace::session session;
    hv::vector_examples::push_back_all(*ints);
    last_trace() = session.json();
    return last_trace().c_str();
}

extern "C" const char* hv_hash_set_insert(const char* keys) {
    const auto ints = parse_ints(keys);
    if (!ints) {
        return nullptr;
    }
    const hv::trace::session session;
    hv::hash_set_examples::insert_all(*ints);
    last_trace() = session.json();
    return last_trace().c_str();
}
