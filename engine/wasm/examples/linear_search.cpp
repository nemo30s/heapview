#include "linear_search.hpp"

#include <hv/trace.hpp>

#include <algorithm>
#include <charconv>
#include <cstddef>
#include <memory>
#include <system_error>

namespace hv::examples {
namespace {

constexpr std::int64_t max_safe_integer = 9'007'199'254'740'991; // 2^53 - 1
constexpr std::string_view separators = ", \t\n";

} // namespace

std::optional<std::vector<std::int64_t>> parse_integers(std::string_view text) {
    std::vector<std::int64_t> values;
    auto start = text.find_first_not_of(separators);
    while (start != std::string_view::npos) {
        const auto stop = std::min(text.find_first_of(separators, start), text.size());
        const std::string_view token = text.substr(start, stop - start);
        const char* const last = std::to_address(token.end());
        std::int64_t v{};
        const auto [next, error] = std::from_chars(std::to_address(token.begin()), last, v);
        if (error != std::errc{} || next != last || v > max_safe_integer || v < -max_safe_integer) {
            return std::nullopt;
        }
        values.push_back(v);
        start = text.find_first_not_of(separators, stop);
    }
    return values;
}

std::int64_t linear_search(std::span<const std::int64_t> values, std::int64_t target) {
    for (std::size_t i = 0; i < values.size(); ++i) {
        const auto index = static_cast<std::int64_t>(i);
        const bool equal = values[i] == target;
        trace::emit(trace::kind::compare,
                    {{"index", index}, {"value", values[i]}, {"target", target}, {"equal", equal}});
        if (equal) {
            trace::emit(trace::kind::return_, {{"index", index}});
            return index;
        }
    }
    trace::emit(trace::kind::return_, {{"index", -1}});
    return -1;
}

} // namespace hv::examples
