#include "content/ds/string/examples/calls.hpp"

#include "content/ds/string/impl.hpp"

#include <hv/calls.hpp>

#include <array>
#include <cstddef>
#include <cstdint>
#include <optional>
#include <string>
#include <string_view>

namespace hv::string_examples {
namespace {

// Chars are what the parser reads: '\0', then printable ASCII up to '~'. Sizes stop at 1000 so a
// run stays small enough to draw and step through.
constexpr std::int64_t last_char = '~';

constexpr std::array methods{
    calls::method{.name = "push_back",
                  .argument = "a char",
                  .min = 0,
                  .max = last_char,
                  .sample = '!',
                  .argument_is = calls::literal::character},
    calls::method{.name = "pop_back"},
    calls::method{.name = calls::subscript,
                  .argument = "an index",
                  .min = 0,
                  .max = 1000,
                  .sample = 0,
                  .value = "a char",
                  .value_min = 0,
                  .value_max = last_char,
                  .value_sample = 'J',
                  .value_is = calls::literal::character},
    calls::method{.name = "reserve", .argument = "a capacity", .min = 0, .max = 1000, .sample = 30},
    calls::method{.name = "shrink_to_fit"},
    calls::method{.name = "clear"},
};

// Where s's chars and terminator are, for the messages that stop a run.
std::string cells(const hv::string& s) {
    const std::string end = std::to_string(s.size());
    return s.size() == 0
               ? "s is empty, so its '\\0' is at 0"
               : "s has chars at 0 to " + std::to_string(s.size() - 1) + " and its '\\0' at " + end;
}

} // namespace

std::optional<calls::error> run_calls(std::string_view program) {
    const auto parsed = calls::parse(program, "s", methods);
    if (!parsed) {
        return parsed.error();
    }
    hv::string s{start};
    for (std::size_t i = 0; i < parsed->size(); ++i) {
        const calls::call& c = (*parsed)[i];
        calls::announce("s", c, i);
        const std::int64_t n = c.argument.value_or(0);
        if (c.name == "push_back") {
            s.push_back(static_cast<char>(n));
        } else if (c.name == "pop_back") {
            if (s.size() == 0) {
                return calls::error{
                    .message = "s is empty here, and pop_back() on an empty string is undefined "
                               "behaviour in C++, so the run stops.",
                    .where = c.where};
            }
            s.pop_back();
        } else if (c.name == calls::subscript) {
            const auto index = static_cast<std::size_t>(n);
            if (c.value) {
                if (index >= s.size()) {
                    return calls::error{.message = "s[" + std::to_string(index) +
                                                   "] = c is past the last char: " + cells(s) +
                                                   ", and writing there is undefined behaviour. "
                                                   "The run stops.",
                                        .where = c.where};
                }
                s.assign(index, static_cast<char>(*c.value));
            } else {
                if (index > s.size()) {
                    return calls::error{.message = "s[" + std::to_string(index) +
                                                   "] is past the terminator: " + cells(s) +
                                                   ", and [] does not check, so this is "
                                                   "undefined behaviour. The run stops.",
                                        .where = c.where};
                }
                static_cast<void>(s[index]);
            }
        } else if (c.name == "reserve") {
            s.reserve(static_cast<std::size_t>(n));
        } else if (c.name == "shrink_to_fit") {
            s.shrink_to_fit();
        } else {
            s.clear();
        }
    }
    return std::nullopt;
}

} // namespace hv::string_examples
