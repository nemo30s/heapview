#pragma once

/// @file
/// The call editor's language: statements such as `s.insert(17);`, `a[2];`, `a[2] = 7;` or
/// `s.push_back('h');` on one container, or on a few objects such as a string and a view of it,
/// checked against the calls a topic's model offers on each. Parsing
/// runs nothing; each topic's runner calls its model for every parsed call, after announcing it
/// with a `call` event so it is a step of its own.

#include <cstddef>
#include <cstdint>
#include <expected>
#include <optional>
#include <span>
#include <string>
#include <string_view>
#include <vector>

namespace hv::calls {

/// Bytes [from, to) of the program text. The language is ASCII, so these are also the
/// JavaScript string offsets of everything before the first character it refuses.
struct span {
    std::size_t from = 0;
    std::size_t to = 0;

    friend bool operator==(const span&, const span&) = default;
};

/// The name of the subscript in a method table: a method of this name is written `a[i];`, which
/// reads element i, or `a[i] = v;`, which assigns it. Its argument is the index.
inline constexpr std::string_view subscript = "operator[]";

/// How an argument is written: a number such as -42, or a char such as 'h', whose value is its
/// code. A char is one printable ASCII character in single quotes, or one of the escapes '\0',
/// '\'' and '\\'.
enum class literal : std::uint8_t { number, character };

/// A call a topic's model offers, such as insert(key).
struct method {
    std::string_view name;
    /// What the argument is, for messages ("a key"), or empty when the call takes none.
    std::string_view argument = {};
    std::int64_t min = 0;
    std::int64_t max = 0;
    /// The argument the messages show in an example call.
    std::int64_t sample = 0;
    /// For the subscript only: what `a[i] = v;` assigns, for messages ("a value"), or empty when
    /// the element can only be read. Its range and the sample the messages show follow.
    std::string_view value = {};
    std::int64_t value_min = 0;
    std::int64_t value_max = 0;
    std::int64_t value_sample = 0;
    /// How the argument and the assigned value are written.
    literal argument_is = literal::number;
    literal value_is = literal::number;
};

/// An object a program may call, such as `s`, and the calls it offers.
struct object {
    std::string_view name;
    std::span<const method> methods;
};

/// One checked statement: a call the topic offers, with an argument in its range.
struct call {
    std::string_view name; ///< Points into the topic's method table.
    std::optional<std::int64_t> argument;
    std::optional<std::int64_t> value; ///< What a subscript assigns; empty when it only reads.
    span where;                        ///< The statement without its `;`.
    literal argument_is = literal::number;
    literal value_is = literal::number;
    std::string_view object; ///< The object called, pointing into the topic's objects table.
};

/// `n` as a program writes it: 42, or 'h' when it is a char's code.
[[nodiscard]] std::string spelled(std::int64_t n, literal as);

/// Why a program cannot run, and the text to underline.
struct error {
    std::string message;
    span where;

    friend bool operator==(const error&, const error&) = default;
};

/// Calls one program may hold, so a run stays a size a reader can step through.
inline constexpr std::size_t max_calls = 100;

/// Parses `text` as calls on any of `objects`, each one of that object's methods. Whitespace and
/// `//` comments may go anywhere between tokens; an empty program is valid and holds no calls.
[[nodiscard]] std::expected<std::vector<call>, error> parse(std::string_view text,
                                                            std::span<const object> objects);

/// Parses `text` as calls on the one container `name`, each one of `methods`.
[[nodiscard]] std::expected<std::vector<call>, error>
parse(std::string_view text, std::string_view name, std::span<const method> methods);

/// Emits the `call` event that starts statement `index` on `name`: its function, argument,
/// assigned value and text span. A number is recorded as one; a char as written, such as "'h'",
/// for the page to show as it is.
void announce(std::string_view name, const call& c, std::size_t index);

/// `{"error":{"message":"…","from":0,"to":1}}`, what the C interface returns for an error.
[[nodiscard]] std::string to_json(const error& e);

} // namespace hv::calls
