#include "hv/trace.hpp"

#include <algorithm>
#include <stdexcept>
#include <string>
#include <type_traits>
#include <utility>

namespace hv::trace {
namespace {

// 2^53 - 1, the largest integer a JavaScript number holds exactly (Number.MAX_SAFE_INTEGER).
constexpr std::int64_t max_safe_integer = 9'007'199'254'740'991;

// The session that emit() records into on this thread, if any.
session*& current() noexcept {
    thread_local session* active = nullptr;
    return active;
}

bool is_field_name(std::string_view name) noexcept {
    const auto lower = [](char c) { return c >= 'a' && c <= 'z'; };
    const auto digit = [](char c) { return c >= '0' && c <= '9'; };
    return !name.empty() && lower(name.front()) &&
           std::ranges::all_of(name, [&](char c) { return lower(c) || digit(c) || c == '_'; });
}

void append_string(std::string& out, std::string_view text) {
    out += '"';
    for (const char c : text) {
        switch (c) {
        case '"':
            out += "\\\"";
            break;
        case '\\':
            out += "\\\\";
            break;
        case '\n':
            out += "\\n";
            break;
        case '\r':
            out += "\\r";
            break;
        case '\t':
            out += "\\t";
            break;
        default:
            if (const auto byte = static_cast<unsigned char>(c); byte < 0x20) {
                constexpr std::string_view hex = "0123456789abcdef";
                out += "\\u00";
                out += hex[byte >> 4U];
                out += hex[byte & 0xFU];
            } else {
                out += c;
            }
        }
    }
    out += '"';
}

void append_value(std::string& out, const value& v) {
    std::visit(
        [&out](const auto& x) {
            using T = std::decay_t<decltype(x)>;
            if constexpr (std::is_same_v<T, bool>) {
                out += x ? "true" : "false";
            } else if constexpr (std::is_same_v<T, std::int64_t>) {
                out += std::to_string(x);
            } else {
                append_string(out, x);
            }
        },
        v);
}

} // namespace

std::string_view name(kind k) noexcept {
    switch (k) {
    case kind::alloc:
        return "alloc";
    case kind::free:
        return "free";
    case kind::hash:
        return "hash";
    case kind::compare:
        return "compare";
    case kind::link:
        return "link";
    case kind::unlink:
        return "unlink";
    case kind::rehash:
        return "rehash";
    case kind::copy:
        return "copy";
    case kind::move:
        return "move";
    case kind::swap:
        return "swap";
    case kind::write:
        return "write";
    case kind::visit:
        return "visit";
    case kind::push:
        return "push";
    case kind::pop:
        return "pop";
    case kind::call:
        return "call";
    case kind::return_:
        return "return";
    }
    return "";
}

session::session(std::size_t max_events) noexcept
    : max_events_{max_events}, outer_{std::exchange(current(), this)} {}

session::~session() {
    current() = outer_;
}

std::string session::json() const {
    std::string out = R"({"version":1,"truncated":)";
    out += truncated_ ? "true" : "false";
    out += R"(,"events":[)";
    for (std::size_t i = 0; i < events_.size(); ++i) {
        const event& e = events_[i];
        out += i == 0 ? "\n" : ",\n";
        out += "{\"kind\":";
        append_string(out, name(e.kind));
        out += ",\"file\":";
        append_string(out, e.file);
        out += ",\"line\":" + std::to_string(e.line) + ",\"data\":{";
        for (std::size_t j = 0; j < e.data.size(); ++j) {
            out += j == 0 ? "" : ",";
            append_string(out, e.data[j].first);
            out += ':';
            append_value(out, e.data[j].second);
        }
        out += "}}";
    }
    out += events_.empty() ? "]}\n" : "\n]}\n";
    return out;
}

void emit(kind k, std::initializer_list<field> data, std::source_location where) {
    session* target = current();
    if (target == nullptr) {
        return;
    }
    if (target->events_.size() >= target->max_events_) {
        target->truncated_ = true;
        return;
    }
    event e{.kind = k, .file = where.file_name(), .line = where.line(), .data = {}};
    e.data.reserve(data.size());
    for (const field& f : data) {
        if (!is_field_name(f.name)) {
            throw std::invalid_argument("trace field name must match [a-z][a-z0-9_]*: " +
                                        std::string{f.name});
        }
        if (const auto* n = std::get_if<std::int64_t>(&f.val);
            n != nullptr && (*n > max_safe_integer || *n < -max_safe_integer)) {
            throw std::out_of_range("trace integer outside ±(2^53 - 1) in field " +
                                    std::string{f.name} + "; record it as a string");
        }
        e.data.emplace_back(std::string{f.name}, f.val);
    }
    target->events_.push_back(std::move(e));
}

} // namespace hv::trace
