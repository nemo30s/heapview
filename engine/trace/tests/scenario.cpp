#include "hv/trace.hpp"

// The events behind tests/snapshots/scenario.json. Their line numbers are part of the snapshot,
// which is why they live apart from the tests.
namespace hv::trace::testing {

void scenario() {
    emit(kind::alloc, {{"block", 1}, {"bytes", 16}});
    emit(kind::hash, {{"key", 55}, {"hash", "55"}, {"bucket", 3}});
    emit(kind::compare, {{"lhs", 55}, {"rhs", 42}, {"equal", false}});
    emit(kind::write, {{"text", "tab\there \"quoted\""}});
    emit(kind::return_, {});
}

} // namespace hv::trace::testing
