#include <hv/calls.hpp>

#include <hv/trace.hpp>

#include <algorithm>
#include <array>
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
constexpr bool is_printable(char c) {
    return c >= ' ' && c <= '~';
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

    // Whether the next character is `c`.
    [[nodiscard]] bool sees(char c) {
        skip();
        return pos_ < text_.size() && text_[pos_] == c;
    }

    bool accept(char c) {
        if (sees(c)) {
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

    // A char in single quotes: one printable character other than ' and \, such as 'h', or one
    // of the escapes '\0', '\'' and '\\'.
    std::optional<span> character() {
        skip();
        const std::string_view rest = text_.substr(pos_);
        std::size_t length = 0;
        if (rest.size() >= 3 && rest[0] == '\'' && is_printable(rest[1]) && rest[1] != '\'' &&
            rest[1] != '\\' && rest[2] == '\'') {
            length = 3;
        } else if (rest.size() >= 4 && rest.starts_with("'\\") &&
                   (rest[2] == '0' || rest[2] == '\'' || rest[2] == '\\') && rest[3] == '\'') {
            length = 4;
        }
        if (length == 0) {
            return std::nullopt;
        }
        pos_ += length;
        return span{.from = pos_ - length, .to = pos_};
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

std::string example(std::string_view name, const method& m) {
    if (m.name == subscript) {
        return std::string{name} + "[" + spelled(m.sample, m.argument_is) + "]" +
               (m.value.empty() ? "" : " = " + spelled(m.value_sample, m.value_is)) + ";";
    }
    return std::string{name} + "." + std::string{m.name} + "(" +
           (m.argument.empty() ? "" : spelled(m.sample, m.argument_is)) + ");";
}

// What a literal is called in messages.
std::string_view noun(literal as) {
    return as == literal::number ? "number" : "char";
}

// "from -100 to 100", or "from ' ' to '~'" for chars.
std::string from_to(std::int64_t min, std::int64_t max, literal as) {
    return "from " + spelled(min, as) + " to " + spelled(max, as) + ".";
}

// The objects' names joined as a list ends: "s", "s or sv", "a, b or c".
std::string listed(std::span<const object> objects, std::string_view last) {
    std::string list;
    for (std::size_t i = 0; i < objects.size(); ++i) {
        const bool closing = i + 1 == objects.size();
        list += (i == 0    ? ""
                 : closing ? " " + std::string{last} + " "
                           : ", ") +
                std::string{objects[i].name};
    }
    return list;
}

std::string names(std::string_view name, std::span<const method> methods) {
    std::string list;
    for (const method& m : methods) {
        list += (list.empty() ? "" : ", ") +
                (m.name == subscript ? std::string{name} + "[i]" : std::string{m.name});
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

// The next literal written `as`, without checking its range.
std::optional<span> literal_at(reader& r, literal as) {
    return as == literal::number ? r.number() : r.character();
}

// The value of a literal `token` written `as`, if it is one from `min` to `max`: a char's is its
// code.
std::optional<std::int64_t> value_of(std::string_view token, literal as, std::int64_t min,
                                     std::int64_t max) {
    if (as == literal::number) {
        return in_range(token, min, max);
    }
    const std::int64_t code = token.size() == 3 ? token[1] : (token[2] == '0' ? 0 : token[2]);
    if (code < min || code > max) {
        return std::nullopt;
    }
    return code;
}

// Why the text at `r` is not a char, when it is a number or a broken char, written the way
// `shown` writes one; nothing when it is something else, which the caller explains.
std::optional<error> not_a_char(reader& r, const std::string& shown) {
    if (r.sees('\'')) {
        return error{.message = "A char is one character in single quotes, such as 'a', or '\\0' "
                                "for the null char.",
                     .where = r.here()};
    }
    if (const auto digits = r.number()) {
        return error{.message = "Write the char in single quotes, as in " + shown,
                     .where = *digits};
    }
    return std::nullopt;
}

} // namespace

std::expected<std::vector<call>, error> parse(std::string_view text,
                                              std::span<const object> objects) {
    const auto fail = [](std::string message, span where) {
        return std::unexpected(error{.message = std::move(message), .where = where});
    };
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
            return fail("Start each call with " + listed(objects, "or") + ", as in " +
                            example(objects.front().name, objects.front().methods.front()),
                        start);
        }
        const auto on = std::ranges::find(objects, r.slice(*target), &object::name);
        if (on == objects.end()) {
            return fail(
                "There is no " + std::string{r.slice(*target)} + " here: " +
                    (objects.size() == 1 ? "the container is called " : "the objects are ") +
                    listed(objects, "and") + ".",
                *target);
        }
        const std::string_view self = on->name;
        const std::span<const method> methods = on->methods;
        const std::string obj{self};
        const auto indexed = std::ranges::find(methods, subscript, &method::name);
        if (r.accept('[')) {
            if (indexed == methods.end()) {
                return fail(obj + " has no [ ] here. It has " + names(self, methods) + ".",
                            {.from = r.pos() - 1, .to = r.pos()});
            }
            const method& m = *indexed;
            const auto index = literal_at(r, m.argument_is);
            if (!index) {
                return fail("Expected an index here, as in " + example(self, m), r.here());
            }
            const auto argument = value_of(r.slice(*index), m.argument_is, m.min, m.max);
            if (!argument) {
                return fail(obj + "[i] takes " + std::string{m.argument} + " " +
                                from_to(m.min, m.max, m.argument_is),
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
                    return fail(obj + "[i] can be read here but not assigned: " + example(self, m),
                                {.from = r.pos() - 1, .to = r.pos()});
                }
                const auto assigned = literal_at(r, m.value_is);
                if (!assigned) {
                    if (m.value_is == literal::character) {
                        if (auto e = not_a_char(r, example(self, m))) {
                            return std::unexpected(std::move(*e));
                        }
                    }
                    return fail("Expected a " + std::string{noun(m.value_is)} + " after =, as in " +
                                    example(self, m),
                                r.here());
                }
                value = value_of(r.slice(*assigned), m.value_is, m.value_min, m.value_max);
                if (!value) {
                    return fail(obj + "[i] can be assigned " + std::string{m.value} + " " +
                                    from_to(m.value_min, m.value_max, m.value_is),
                                *assigned);
                }
                where.to = r.pos();
            }
            if (!r.accept(';')) {
                return fail("Expected ; to end the call.", r.here());
            }
            calls.push_back({.name = m.name,
                             .argument = argument,
                             .value = value,
                             .where = where,
                             .argument_is = m.argument_is,
                             .value_is = m.value_is,
                             .object = self});
            continue;
        }
        if (!r.accept('.')) {
            return fail(std::string{indexed == methods.end() ? "Expected a . after "
                                                             : "Expected . or [ after "} +
                            obj + ", as in " + example(self, methods[0]),
                        r.here());
        }
        const auto name = r.identifier();
        if (!name) {
            return fail("Expected the name of a call after " + obj + ".", r.here());
        }
        const auto m = std::ranges::find(methods, r.slice(*name), &method::name);
        if (m == methods.end()) {
            return fail(obj + "." + std::string{r.slice(*name)} +
                            " is not a call this model has. It has " + names(self, methods) + ".",
                        *name);
        }
        if (!r.accept('(')) {
            return fail("Expected ( after " + obj + "." + std::string{m->name} + ", as in " +
                            example(self, *m),
                        r.here());
        }
        const span open = {.from = name->to, .to = r.pos()};
        // A call that takes nothing reads a number, to say so.
        const literal as = m->argument.empty() ? literal::number : m->argument_is;
        const auto token = literal_at(r, as);
        std::optional<std::int64_t> argument;
        if (token) {
            if (m->argument.empty()) {
                return fail(std::string{m->name} + " takes nothing: " + example(self, *m), *token);
            }
            argument = value_of(r.slice(*token), as, m->min, m->max);
            if (!argument) {
                return fail(std::string{m->name} + " takes " + std::string{m->argument} + " " +
                                from_to(m->min, m->max, as),
                            *token);
            }
        } else if (as == literal::character && !r.sees(')')) {
            if (auto e = not_a_char(r, example(self, *m))) {
                return std::unexpected(std::move(*e));
            }
        }
        if (!r.accept(')')) {
            return fail(token ? "Expected ) after the " + std::string{noun(as)} + "."
                              : "Expected a " + std::string{noun(as)} + " or ) here, as in " +
                                    example(self, *m),
                        r.here());
        }
        const span where = {.from = target->from, .to = r.pos()};
        if (!m->argument.empty() && !argument) {
            return fail(std::string{m->name} + " needs " + std::string{m->argument} + ", as in " +
                            example(self, *m),
                        {.from = open.from, .to = where.to});
        }
        if (!r.accept(';')) {
            return fail("Expected ; to end the call.", r.here());
        }
        calls.push_back({.name = m->name,
                         .argument = argument,
                         .value = std::nullopt,
                         .where = where,
                         .argument_is = m->argument_is,
                         .object = self});
    }
    return calls;
}

std::expected<std::vector<call>, error> parse(std::string_view text, std::string_view name,
                                              std::span<const method> methods) {
    const std::array one{object{.name = name, .methods = methods}};
    return parse(text, one);
}

std::string spelled(std::int64_t n, literal as) {
    if (as == literal::number) {
        return std::to_string(n);
    }
    switch (n) {
    case 0:
        return R"('\0')";
    case '\'':
        return R"('\'')";
    case '\\':
        return R"('\\')";
    default:
        return std::string{'\'', static_cast<char>(n), '\''};
    }
}

void announce(std::string_view name, const call& c, std::size_t index) {
    const auto wide = [](std::size_t n) { return static_cast<std::int64_t>(n); };
    // A number as one, a char as written.
    const auto recorded = [](std::int64_t n, literal as) {
        return as == literal::number ? trace::value{n} : trace::value{spelled(n, as)};
    };
    const std::string function{c.name};
    const std::string obj{name};
    // One line for every form, the line the editor highlights for a call.
    const auto here = std::source_location::current();
    if (c.argument && c.value) {
        trace::emit(trace::kind::call,
                    {{"function", function},
                     {"object", obj},
                     {"argument", recorded(*c.argument, c.argument_is)},
                     {"value", recorded(*c.value, c.value_is)},
                     {"statement", wide(index)},
                     {"from", wide(c.where.from)},
                     {"to", wide(c.where.to)}},
                    here);
    } else if (c.argument) {
        trace::emit(trace::kind::call,
                    {{"function", function},
                     {"object", obj},
                     {"argument", recorded(*c.argument, c.argument_is)},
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
