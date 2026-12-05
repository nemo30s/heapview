#include "examples/linear_search.hpp"

#include <hv/trace.hpp>

#include <string>

// The C interface JavaScript calls through ccall. Each function returns the run's trace as JSON,
// or null for input it cannot parse. The text stays valid until the next call.
namespace {

std::string& last_trace() {
    static std::string json;
    return json;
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
