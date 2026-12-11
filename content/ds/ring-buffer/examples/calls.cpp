#include "content/ds/ring-buffer/examples/calls.hpp"

#include "content/ds/ring-buffer/impl.hpp"

#include <hv/calls.hpp>

#include <array>
#include <cstddef>
#include <cstdint>
#include <limits>
#include <optional>
#include <string>
#include <string_view>

namespace hv::ring_buffer_examples {
namespace {

constexpr std::array methods{
    calls::method{.name = "push",
                  .argument = "a value",
                  .min = std::numeric_limits<int>::min(),
                  .max = std::numeric_limits<int>::max(),
                  .sample = 17},
    calls::method{.name = "pop"},
};

} // namespace

std::optional<calls::error> run_calls(std::string_view program) {
    const auto parsed = calls::parse(program, "q", methods);
    if (!parsed) {
        return parsed.error();
    }
    hv::ring_buffer<int, capacity> q;
    for (std::size_t i = 0; i < parsed->size(); ++i) {
        const calls::call& c = (*parsed)[i];
        calls::announce("q", c, i);
        if (c.name == "push") {
            if (q.full()) {
                return calls::error{
                    .message = "q is full here: all " + std::to_string(capacity) +
                               " cells hold elements, and a push would overwrite the oldest one, "
                               "so the run stops.",
                    .where = c.where};
            }
            q.push(static_cast<int>(c.argument.value_or(0)));
        } else {
            if (q.empty()) {
                return calls::error{
                    .message =
                        "q is empty here, and pop() has nothing to remove, so the run stops.",
                    .where = c.where};
            }
            q.pop();
        }
    }
    return std::nullopt;
}

} // namespace hv::ring_buffer_examples
