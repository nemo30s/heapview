#include "content/ds/string-view/examples/calls.hpp"

#include "content/ds/string-view/impl.hpp"
#include "content/ds/string/impl.hpp"

#include <hv/calls.hpp>

#include <array>
#include <cstddef>
#include <cstdint>
#include <optional>
#include <string>
#include <string_view>

namespace hv::string_view_examples {
namespace {

// Chars are what the parser reads: '\0', then printable ASCII up to '~'. Sizes stop at 1000 so a
// run stays small enough to draw and step through.
constexpr std::int64_t last_char = '~';

constexpr std::array string_methods{
    calls::method{.name = "push_back",
                  .argument = "a char",
                  .min = 0,
                  .max = last_char,
                  .sample = '?',
                  .argument_is = calls::literal::character},
    calls::method{.name = calls::subscript,
                  .argument = "an index",
                  .min = 0,
                  .max = 1000,
                  .sample = 7,
                  .value = "a char",
                  .value_min = 0,
                  .value_max = last_char,
                  .value_sample = 'H',
                  .value_is = calls::literal::character},
    calls::method{.name = "reserve", .argument = "a capacity", .min = 0, .max = 1000, .sample = 20},
    calls::method{.name = "shrink_to_fit"},
};

constexpr std::array view_methods{
    calls::method{
        .name = "remove_prefix", .argument = "a count", .min = 0, .max = 1000, .sample = 7},
    calls::method{
        .name = "remove_suffix", .argument = "a count", .min = 0, .max = 1000, .sample = 1},
    calls::method{.name = calls::subscript, .argument = "an index", .min = 0, .max = 1000},
};

constexpr std::array objects{calls::object{.name = "s", .methods = string_methods},
                             calls::object{.name = "sv", .methods = view_methods}};

std::string number(std::size_t n) {
    return std::to_string(n);
}

// Where sv's chars are, for the messages that stop a run.
std::string chars(const hv::string_view& sv) {
    return sv.size() == 0 ? std::string{"sv is empty"}
                          : "sv has " + number(sv.size()) + " chars, sv[0] to sv[" +
                                number(sv.size() - 1) + "]";
}

// Where s's chars are now, for the message that stops a read through a dangling view.
std::string where(std::int64_t block) {
    return block == 0 ? std::string{"the buffer inside s"} : "block " + std::to_string(block);
}

// One call on s, as the string's own runner makes it; an error when it is undefined behaviour.
std::optional<calls::error> on_string(hv::string& s, const calls::call& c) {
    const std::int64_t n = c.argument.value_or(0);
    if (c.name == "push_back") {
        s.push_back(static_cast<char>(n));
    } else if (c.name == calls::subscript) {
        const auto index = static_cast<std::size_t>(n);
        const std::string end =
            "s has chars at 0 to " + number(s.size() - 1) + " and its '\\0' at " + number(s.size());
        if (c.value) {
            if (index >= s.size()) {
                return calls::error{.message = "s[" + number(index) +
                                               "] = c is past the last char: " + end +
                                               ", and writing there is undefined behaviour. The "
                                               "run stops.",
                                    .where = c.where};
            }
            s.assign(index, static_cast<char>(*c.value));
        } else {
            if (index > s.size()) {
                return calls::error{.message = "s[" + number(index) +
                                               "] is past the terminator: " + end +
                                               ", and [] does not check, so this is undefined "
                                               "behaviour. The run stops.",
                                    .where = c.where};
            }
            static_cast<void>(s[index]);
        }
    } else if (c.name == "reserve") {
        s.reserve(static_cast<std::size_t>(n));
    } else {
        s.shrink_to_fit();
    }
    return std::nullopt;
}

// One call on sv; an error when it is undefined behaviour.
std::optional<calls::error> on_view(const hv::string& s, hv::string_view& sv,
                                    const calls::call& c) {
    const auto n = static_cast<std::size_t>(c.argument.value_or(0));
    if (c.name == calls::subscript) {
        if (sv.block() != s.block_id()) {
            return calls::error{
                .message = "sv still points into block " + std::to_string(sv.block()) +
                           ", which s freed when it moved its chars to " + where(s.block_id()) +
                           ". sv dangles: reading through it is undefined behaviour, so the run "
                           "stops.",
                .where = c.where};
        }
        if (n >= sv.size()) {
            return calls::error{.message = "sv[" + number(n) + "] is past the end: " + chars(sv) +
                                           ". A view has no '\\0' after its last char, and [] "
                                           "does not check, so this is undefined behaviour. The "
                                           "run stops.",
                                .where = c.where};
        }
        static_cast<void>(sv[n]);
        return std::nullopt;
    }
    if (n > sv.size()) {
        return calls::error{.message = std::string{c.name} + "(" + number(n) +
                                       ") removes more chars than sv has: " + chars(sv) +
                                       ". Removing more than the size is undefined behaviour, so "
                                       "the run stops.",
                            .where = c.where};
    }
    if (c.name == "remove_prefix") {
        sv.remove_prefix(n);
    } else {
        sv.remove_suffix(n);
    }
    return std::nullopt;
}

} // namespace

std::optional<calls::error> run_calls(std::string_view program) {
    const auto parsed = calls::parse(program, objects);
    if (!parsed) {
        return parsed.error();
    }
    hv::string s{start};
    hv::string_view sv{s};
    for (std::size_t i = 0; i < parsed->size(); ++i) {
        const calls::call& c = (*parsed)[i];
        calls::announce(c.object, c, i);
        auto stop = c.object == "s" ? on_string(s, c) : on_view(s, sv, c);
        if (stop) {
            return stop;
        }
    }
    return std::nullopt;
}

} // namespace hv::string_view_examples
