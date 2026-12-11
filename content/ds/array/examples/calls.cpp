#include "content/ds/array/examples/calls.hpp"

#include "content/ds/array/impl.hpp"

#include <hv/calls.hpp>

#include <array>
#include <cstddef>
#include <cstdint>
#include <limits>
#include <optional>
#include <string>
#include <string_view>

namespace hv::array_examples {
namespace {

constexpr std::int64_t int_min = std::numeric_limits<int>::min();
constexpr std::int64_t int_max = std::numeric_limits<int>::max();

constexpr std::array methods{
    calls::method{.name = calls::subscript,
                  .argument = "an index",
                  .min = 0,
                  .max = 1000,
                  .sample = 2,
                  .value = "a value",
                  .value_min = int_min,
                  .value_max = int_max,
                  .value_sample = 7},
    calls::method{.name = "at", .argument = "an index", .min = 0, .max = 1000, .sample = 3},
    calls::method{.name = "front"},
    calls::method{.name = "back"},
    calls::method{
        .name = "fill", .argument = "a value", .min = int_min, .max = int_max, .sample = 0},
};

// The indices a has, for the messages that stop a run.
std::string cells() {
    return "a has cells 0 to " + std::to_string(size - 1);
}

} // namespace

std::optional<calls::error> run_calls(std::string_view program) {
    const auto parsed = calls::parse(program, "a", methods);
    if (!parsed) {
        return parsed.error();
    }
    hv::array<int, size> a;
    for (std::size_t i = 0; i < parsed->size(); ++i) {
        const calls::call& c = (*parsed)[i];
        calls::announce("a", c, i);
        const auto index = static_cast<std::size_t>(c.argument.value_or(0));
        if (c.name == calls::subscript) {
            if (index >= size) {
                return calls::error{
                    .message = "a[" + std::to_string(index) + "] is past the end: " + cells() +
                               ", and [] does not check, so this is undefined behaviour. The "
                               "run stops.",
                    .where = c.where};
            }
            if (c.value) {
                a.assign(index, static_cast<int>(*c.value));
            } else {
                static_cast<void>(a[index]);
            }
        } else if (c.name == "at") {
            if (index >= size) {
                return calls::error{.message = "a.at(" + std::to_string(index) +
                                               ") throws std::out_of_range: at checks the index, "
                                               "and " +
                                               cells() + ". The run stops.",
                                    .where = c.where};
            }
            static_cast<void>(a.at(index));
        } else if (c.name == "front") {
            static_cast<void>(a.front());
        } else if (c.name == "back") {
            static_cast<void>(a.back());
        } else {
            a.fill(static_cast<int>(c.argument.value_or(0)));
        }
    }
    return std::nullopt;
}

} // namespace hv::array_examples
