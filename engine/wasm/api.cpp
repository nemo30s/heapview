#include "content/ds/array/examples/calls.hpp"
#include "content/ds/hash-set/examples/calls.hpp"
#include "content/ds/ring-buffer/examples/calls.hpp"
#include "content/ds/string-view/examples/calls.hpp"
#include "content/ds/string/examples/calls.hpp"
#include "content/ds/vector/examples/calls.hpp"
#include "examples/linear_search.hpp"

#include <hv/calls.hpp>
#include <hv/trace.hpp>

#include <string>

// The C interface JavaScript calls through ccall. Each function returns the run's trace as JSON;
// linear search returns null for input it cannot parse, and the call runners an error object with
// the text to underline. The text stays valid until the next call.
namespace {

std::string& last_trace() {
    static std::string json;
    return json;
}

template <typename Run> const char* run_program(Run run, const char* program) {
    const hv::trace::session session;
    const auto error = run(program);
    last_trace() = error ? hv::calls::to_json(*error) : session.json();
    return last_trace().c_str();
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

extern "C" const char* hv_vector_calls(const char* program) {
    return run_program(hv::vector_examples::run_calls, program);
}

extern "C" const char* hv_hash_set_calls(const char* program) {
    return run_program(hv::hash_set_examples::run_calls, program);
}

extern "C" const char* hv_ring_buffer_calls(const char* program) {
    return run_program(hv::ring_buffer_examples::run_calls, program);
}

extern "C" const char* hv_array_calls(const char* program) {
    return run_program(hv::array_examples::run_calls, program);
}

extern "C" const char* hv_string_calls(const char* program) {
    return run_program(hv::string_examples::run_calls, program);
}

extern "C" const char* hv_string_view_calls(const char* program) {
    return run_program(hv::string_view_examples::run_calls, program);
}
