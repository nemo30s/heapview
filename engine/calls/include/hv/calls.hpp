#pragma once

/// @file
/// The call editor's language: statements such as `s.insert(17);` on one container, checked
/// against the calls a topic's model offers. Parsing runs nothing; each topic's runner calls its
/// model for every parsed call, after announcing it with a `call` event so it is a step of its own.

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

/// A call a topic's model offers, such as insert(key).
struct method {
    std::string_view name;
    /// What the argument is, for messages ("a key"), or empty when the call takes none.
    std::string_view argument = {};
    std::int64_t min = 0;
    std::int64_t max = 0;
    /// The argument the messages show in an example call.
    std::int64_t sample = 0;
};

/// One checked statement: a call the topic offers, with an argument in its range.
struct call {
    std::string_view name; ///< Points into the topic's method table.
    std::optional<std::int64_t> argument;
    span where; ///< The statement without its `;`.
};

/// Why a program cannot run, and the text to underline.
struct error {
    std::string message;
    span where;

    friend bool operator==(const error&, const error&) = default;
};

/// Calls one program may hold, so a run stays a size a reader can step through.
inline constexpr std::size_t max_calls = 100;

/// Parses `text` as calls on `object`, each one of `methods`. Whitespace and `//` comments may
/// go anywhere between tokens; an empty program is valid and holds no calls.
[[nodiscard]] std::expected<std::vector<call>, error>
parse(std::string_view text, std::string_view object, std::span<const method> methods);

/// Emits the `call` event that starts statement `index`: its function, argument and text span.
void announce(std::string_view object, const call& c, std::size_t index);

/// `{"error":{"message":"…","from":0,"to":1}}`, what the C interface returns for an error.
[[nodiscard]] std::string to_json(const error& e);

} // namespace hv::calls
