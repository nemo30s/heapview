#include "content/ds/vector/examples/calls.hpp"

#include "content/ds/vector/impl.hpp"

#include <hv/calls.hpp>

#include <array>
#include <cstddef>
#include <limits>
#include <optional>
#include <string_view>

namespace hv::vector_examples {
namespace {

constexpr std::int64_t int_min = std::numeric_limits<int>::min();
constexpr std::int64_t int_max = std::numeric_limits<int>::max();

// Sizes stop at 1000 so a run stays small enough to draw and step through.
constexpr std::array methods{
    calls::method{
        .name = "push_back", .argument = "a value", .min = int_min, .max = int_max, .sample = 17},
    calls::method{.name = "pop_back"},
    calls::method{.name = "reserve", .argument = "a capacity", .min = 0, .max = 1000, .sample = 10},
    calls::method{.name = "resize", .argument = "a size", .min = 0, .max = 1000, .sample = 10},
    calls::method{.name = "clear"},
    calls::method{.name = "shrink_to_fit"},
};

} // namespace

std::optional<calls::error> run_calls(std::string_view program) {
    const auto parsed = calls::parse(program, "v", methods);
    if (!parsed) {
        return parsed.error();
    }
    hv::vector<int> v;
    for (std::size_t i = 0; i < parsed->size(); ++i) {
        const calls::call& c = (*parsed)[i];
        calls::announce("v", c, i);
        const std::int64_t n = c.argument.value_or(0);
        if (c.name == "push_back") {
            v.push_back(static_cast<int>(n));
        } else if (c.name == "pop_back") {
            if (v.size() == 0) {
                return calls::error{
                    .message = "v is empty here, and pop_back() on an empty vector is undefined "
                               "behaviour in C++, so the run stops.",
                    .where = c.where};
            }
            v.pop_back();
        } else if (c.name == "reserve") {
            v.reserve(static_cast<std::size_t>(n));
        } else if (c.name == "resize") {
            v.resize(static_cast<std::size_t>(n));
        } else if (c.name == "clear") {
            v.clear();
        } else {
            v.shrink_to_fit();
        }
    }
    return std::nullopt;
}

} // namespace hv::vector_examples
