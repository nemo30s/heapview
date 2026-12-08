#pragma once

/// @file
/// Records what instrumented containers do, as the trace format in
/// engine/trace/trace.schema.json (ADR 0002). Containers call emit(); a session collects the
/// events and writes them as JSON.

#include <cstddef>
#include <cstdint>
#include <initializer_list>
#include <source_location>
#include <span>
#include <string>
#include <string_view>
#include <utility>
#include <variant>
#include <vector>

namespace hv::trace {

/// What one step did. Mirrors `kind` in the schema; `return_` is written as "return".
enum class kind : std::uint8_t {
    alloc,
    free,
    hash,
    compare,
    link,
    unlink,
    rehash,
    copy,
    move,
    swap,
    write,
    visit,
    push,
    pop,
    call,
    return_,
};

/// The schema name of a kind, for example "return" for kind::return_.
[[nodiscard]] std::string_view name(kind k) noexcept;

/// A value a caption or the visual needs. Integers must fit in ±(2^53 − 1) so JavaScript reads
/// them exactly; record wider values, such as 64-bit hashes, as decimal strings.
using value = std::variant<std::int64_t, std::string, bool>;

/// A named value passed to emit(), written `{"bucket", 3}` at the call site. The name matches
/// [a-z][a-z0-9_]*.
struct field {
    field(std::string_view field_name, value field_value)
        : name{field_name}, val{std::move(field_value)} {}

    std::string_view name;
    value val;
};

/// One recorded step.
struct event {
    trace::kind kind{};
    std::string file;
    std::uint_least32_t line{};
    std::vector<std::pair<std::string, value>> data;
};

/// Records one step in the current session. `where` defaults to the caller's location, which is
/// the line the editor highlights for this step.
/// @throws std::invalid_argument if a field name does not match [a-z][a-z0-9_]*.
/// @throws std::out_of_range if an integer is outside ±(2^53 − 1).
void emit(kind k, std::initializer_list<field> data,
          std::source_location where = std::source_location::current());

/// Events a session keeps before it stops recording. Past this the page shows aggregate views
/// instead of steps (blueprint, technical architecture).
inline constexpr std::size_t default_max_events = 10'000;

/// Records every event emitted on this thread while it is alive. Sessions nest: the innermost one
/// records, and the outer one resumes when it ends. Without a session, emit() does nothing, so
/// instrumented code also runs untraced, for example in differential tests.
class session {
public:
    explicit session(std::size_t max_events = default_max_events) noexcept;
    ~session();
    session(const session&) = delete;
    session& operator=(const session&) = delete;
    session(session&&) = delete;
    session& operator=(session&&) = delete;

    [[nodiscard]] std::span<const event> events() const noexcept { return events_; }

    /// True once an event was dropped because the session already held `max_events`.
    [[nodiscard]] bool truncated() const noexcept { return truncated_; }

    /// The trace as JSON, one event per line so snapshot diffs stay readable.
    [[nodiscard]] std::string json() const;

private:
    friend void emit(kind k, std::initializer_list<field> data, std::source_location where);

    std::vector<event> events_;
    std::size_t max_events_;
    bool truncated_ = false;
    session* outer_;
};

} // namespace hv::trace
