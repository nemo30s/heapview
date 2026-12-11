#include <hv/calls.hpp>

#include <hv/trace.hpp>

#include <algorithm>
#include <charconv>
#include <cstddef>
#include <cstdint>
#include <expected>
#include <memory>
#include <optional>
#include <source_location>
#include <span>
#include <string>
#include <string_view>
#include <system_error>
#include <vector>

namespace hv::calls {
namespace {

constexpr bool is_letter(char c) {
    return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z');
}
constexpr bool is_digit(char c) {
    return c >= '0' && c <= '9';
}
constexpr bool is_space(char c) {
    return c == ' ' || c == '\t' || c == '\n' || c == '\r';
}

// Reads tokens left to right, skipping whitespace and comments before each one.
class reader {
public:
    explicit reader(std::string_view text) : text_(text) {}

    [[nodiscard]] bool at_end() {
        skip();
        return pos_ == text_.size();
    }

    [[nodiscard]] std::size_t pos() const { return pos_; }

    [[nodiscard]] std::string_view slice(span s) const {
        return text_.substr(s.from, s.to - s.from);
    }

    // The next character, to underline when it is not what was expected; empty at the end.
    [[nodiscard]] span here() {
        skip();
        return {.from = pos_, .to = std::min(pos_ + 1, text_.size())};
    }

    bool accept(char c) {
        skip();
        if (pos_ < text_.size() && text_[pos_] == c) {
            ++pos_;
            return true;
        }
        return false;
    }

    std::optional<span> identifier() {
        skip();
        const std::size_t start = pos_;
        if (pos_ == text_.size() || !(is_letter(text_[pos_]) || text_[pos_] == '_')) {
            return std::nullopt;
        }
        while (pos_ < text_.size() &&
               (is_letter(text_[pos_]) || is_digit(text_[pos_]) || text_[pos_] == '_')) {
            ++pos_;
        }
        return span{.from = start, .to = pos_};
    }

    // An optional sign then digits, such as -42.
    std::optional<span> number() {
        skip();
        const std::size_t start = pos_;
        if (pos_ < text_.size() && (text_[pos_] == '-' || text_[pos_] == '+')) {
            ++pos_;
        }
        const std::size_t digits = pos_;
        while (pos_ < text_.size() && is_digit(text_[pos_])) {
            ++pos_;
        }
        if (pos_ == digits) {
            pos_ = start;
            return std::nullopt;
        }
        return span{.from = start, .to = pos_};
    }

private:
    void skip() {
        while (pos_ < text_.size()) {
            if (is_space(text_[pos_])) {
                ++pos_;
            } else if (text_.substr(pos_).starts_with("//")) {
                pos_ = std::min(text_.find('\n', pos_), text_.size());
            } else {
                return;
            }
        }
    }

    std::string_view text_;
    std::size_t pos_ = 0;
};

std::string example(std::string_view object, const method& m) {
    if (m.name == subscript) {
        return std::string{object} + "[" + std::to_string(m.sample) + "]" +
               (m.value.empty() ? "" : " = " + std::to_string(m.value_sample)) + ";";
    }
    return std::string{object} + "." + std::string{m.name} + "(" +
           (m.argument.empty() ? "" : std::to_string(m.sample)) + ");";
}

std::string names(std::string_view object, std::span<const method> methods) {
    std::string list;
    for (const method& m : methods) {
        list += (list.empty() ? "" : ", ") +
                (m.name == subscript ? std::string{object} + "[i]" : std::string{m.name});
    }
    return list;
}

// The integer `token`, such as -42 or +4, if it is one from `min` to `max`.
std::optional<std::int64_t> in_range(std::string_view token, std::int64_t min, std::int64_t max) {
    // from_chars takes no leading +.
    const std::string_view digits = token.starts_with('+') ? token.substr(1) : token;
    std::int64_t value{};
    const char* const last = std::to_address(digits.end());
    const auto [next, problem] = std::from_chars(std::to_address(digits.begin()), last, value);
    if (problem != std::errc{} || next != last || value < min || value > max) {
        return std::nullopt;
    }
    return value;
}

} // namespace

std::expected<std::vector<call>, error> parse(std::string_view text, std::string_view object,
                                              std::span<const method> methods) {
    const auto fail = [](std::string message, span where) {
        return std::unexpected(error{.message = std::move(message), .where = where});
    };
    const std::string obj{object};
    std::vector<call> calls;
    reader r{text};
    while (!r.at_end()) {
        const span start = r.here();
        if (calls.size() == max_calls) {
            return fail("Up to " + std::to_string(max_calls) + " calls can run at a time.",
                        {.from = start.from, .to = text.size()});
        }
        const auto target = r.identifier();
        if (!target) {
            return fail("Start each call with " + obj + ", as in " + example(object, methods[0]),
                        start);
        }
        if (r.slice(*target) != object) {
            return fail("There is no " + std::string{r.slice(*target)} +
                            " here: the container is called " + obj + ".",
                        *target);
        }
        const auto indexed = std::ranges::find(methods, subscript, &method::name);
        if (r.accept('[')) {
            if (indexed == methods.end()) {
                return fail(obj + " has no [ ] here. It has " + names(object, methods) + ".",
                            {.from = r.pos() - 1, .to = r.pos()});
            }
            const method& m = *indexed;
            const auto index = r.number();
            if (!index) {
                return fail("Expected an index here, as in " + example(object, m), r.here());
            }
            const auto argument = in_range(r.slice(*index), m.min, m.max);
            if (!argument) {
                return fail(obj + "[i] takes " + std::string{m.argument} + " from " +
                                std::to_string(m.min) + " to " + std::to_string(m.max) + ".",
                            *index);
            }
            if (!r.accept(']')) {
                return fail("Expected ] after the index.", r.here());
            }
            // Looking for = skips the spaces after ], which the statement does not hold.
            span where = {.from = target->from, .to = r.pos()};
            std::optional<std::int64_t> value;
            if (r.accept('=')) {
                if (m.value.empty()) {
                    return fail(obj +
                                    "[i] can be read here but not assigned: " + example(object, m),
                                {.from = r.pos() - 1, .to = r.pos()});
                }
                const auto assigned = r.number();
                if (!assigned) {
                    return fail("Expected a number after =, as in " + example(object, m), r.here());
                }
                value = in_range(r.slice(*assigned), m.value_min, m.value_max);
                if (!value) {
                    return fail(obj + "[i] can be assigned " + std::string{m.value} + " from " +
                                    std::to_string(m.value_min) + " to " +
                                    std::to_string(m.value_max) + ".",
                                *assigned);
                }
                where.to = r.pos();
            }
            if (!r.accept(';')) {
                return fail("Expected ; to end the call.", r.here());
            }
            calls.push_back({.name = m.name, .argument = argument, .value = value, .where = where});
            continue;
        }
        if (!r.accept('.')) {
            return fail(std::string{indexed == methods.end() ? "Expected a . after "
                                                             : "Expected . or [ after "} +
                            obj + ", as in " + example(object, methods[0]),
                        r.here());
        }
        const auto name = r.identifier();
        if (!name) {
            return fail("Expected the name of a call after " + obj + ".", r.here());
        }
        const auto m = std::ranges::find(methods, r.slice(*name), &method::name);
        if (m == methods.end()) {
            return fail(obj + "." + std::string{r.slice(*name)} +
                            " is not a call this model has. It has " + names(object, methods) + ".",
                        *name);
        }
        if (!r.accept('(')) {
            return fail("Expected ( after " + obj + "." + std::string{m->name} + ", as in " +
                            example(object, *m),
                        r.here());
        }
        const span open = {.from = name->to, .to = r.pos()};
        const auto digits = r.number();
        std::optional<std::int64_t> argument;
        if (digits) {
            if (m->argument.empty()) {
                return fail(std::string{m->name} + " takes nothing: " + example(object, *m),
                            *digits);
            }
            argument = in_range(r.slice(*digits), m->min, m->max);
            if (!argument) {
                return fail(std::string{m->name} + " takes " + std::string{m->argument} + " from " +
                                std::to_string(m->min) + " to " + std::to_string(m->max) + ".",
                            *digits);
            }
        }
        if (!r.accept(')')) {
            return fail(digits ? "Expected ) after the number."
                               : "Expected a number or ) here, as in " + example(object, *m),
                        r.here());
        }
        const span where = {.from = target->from, .to = r.pos()};
        if (!m->argument.empty() && !argument) {
            return fail(std::string{m->name} + " needs " + std::string{m->argument} + ", as in " +
                            example(object, *m),
                        {.from = open.from, .to = where.to});
        }
        if (!r.accept(';')) {
            return fail("Expected ; to end the call.", r.here());
        }
        calls.push_back(
            {.name = m->name, .argument = argument, .value = std::nullopt, .where = where});
    }
    return calls;
}

void announce(std::string_view object, const call& c, std::size_t index) {
    const auto wide = [](std::size_t n) { return static_cast<std::int64_t>(n); };
    const std::string function{c.name};
    const std::string obj{object};
    // One line for every form, the line the editor highlights for a call.
    const auto here = std::source_location::current();
    if (c.argument && c.value) {
        trace::emit(trace::kind::call,
                    {{"function", function},
                     {"object", obj},
                     {"argument", *c.argument},
                     {"value", *c.value},
                     {"statement", wide(index)},
                     {"from", wide(c.where.from)},
                     {"to", wide(c.where.to)}},
                    here);
    } else if (c.argument) {
        trace::emit(trace::kind::call,
                    {{"function", function},
                     {"object", obj},
                     {"argument", *c.argument},
                     {"statement", wide(index)},
                     {"from", wide(c.where.from)},
                     {"to", wide(c.where.to)}},
                    here);
    } else {
        trace::emit(trace::kind::call,
                    {{"function", function},
                     {"object", obj},
                     {"statement", wide(index)},
                     {"from", wide(c.where.from)},
                     {"to", wide(c.where.to)}},
                    here);
    }
}

std::string to_json(const error& e) {
    std::string out = R"({"error":{"message":")";
    for (const char c : e.message) {
        if (c == '"' || c == '\\') {
            out += '\\';
            out += c;
        } else if (static_cast<unsigned char>(c) < 0x20) {
            out += ' ';
        } else {
            out += c;
        }
    }
    out += R"(","from":)" + std::to_string(e.where.from) + R"(,"to":)" +
           std::to_string(e.where.to) + "}}";
    return out;
}

} // namespace hv::calls
