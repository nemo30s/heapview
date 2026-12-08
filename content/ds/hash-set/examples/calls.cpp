#include "content/ds/hash-set/examples/calls.hpp"

#include "content/ds/hash-set/impl.hpp"

#include <hv/calls.hpp>

#include <array>
#include <cstddef>
#include <limits>
#include <optional>
#include <string_view>

namespace hv::hash_set_examples {
namespace {

constexpr std::int64_t int_min = std::numeric_limits<int>::min();
constexpr std::int64_t int_max = std::numeric_limits<int>::max();

// Sizes stop at 1000 so a run stays small enough to draw and step through.
constexpr std::array methods{
    calls::method{
        .name = "insert", .argument = "a key", .min = int_min, .max = int_max, .sample = 17},
    calls::method{
        .name = "erase", .argument = "a key", .min = int_min, .max = int_max, .sample = 7},
    calls::method{
        .name = "find", .argument = "a key", .min = int_min, .max = int_max, .sample = 42},
    calls::method{
        .name = "count", .argument = "a key", .min = int_min, .max = int_max, .sample = 42},
    calls::method{
        .name = "contains", .argument = "a key", .min = int_min, .max = int_max, .sample = 42},
    calls::method{.name = "reserve", .argument = "a count", .min = 0, .max = 1000, .sample = 20},
    calls::method{
        .name = "rehash", .argument = "a bucket count", .min = 0, .max = 1000, .sample = 20},
};

} // namespace

std::optional<calls::error> run_calls(std::string_view program) {
    const auto parsed = calls::parse(program, "s", methods);
    if (!parsed) {
        return parsed.error();
    }
    hv::unordered_set<int> s(5);
    for (std::size_t i = 0; i < parsed->size(); ++i) {
        const calls::call& c = (*parsed)[i];
        calls::announce("s", c, i);
        const std::int64_t n = c.argument.value_or(0);
        const auto key = static_cast<int>(n);
        const auto count = static_cast<std::size_t>(n);
        if (c.name == "insert") {
            s.insert(key);
        } else if (c.name == "erase") {
            s.erase(key);
        } else if (c.name == "find") {
            static_cast<void>(s.find(key));
        } else if (c.name == "count") {
            static_cast<void>(s.count(key));
        } else if (c.name == "contains") {
            static_cast<void>(s.contains(key));
        } else if (c.name == "reserve") {
            s.reserve(count);
        } else {
            s.rehash(count);
        }
    }
    return std::nullopt;
}

} // namespace hv::hash_set_examples
