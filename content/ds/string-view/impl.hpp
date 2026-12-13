#pragma once

/// @file
/// hv::string_view models std::string_view from libstdc++ 16 (include/std/string_view): a 16 B
/// object holding the length _M_len and the pointer _M_str into chars it does not own, here the
/// chars of an hv::string. Making one copies no char; remove_prefix and remove_suffix change only
/// its two fields. When the string moves its chars to another block, the view still points at the
/// old one: it dangles. Every change of its fields and every char it reads is one trace event.

#include "content/ds/string/impl.hpp"

#include <hv/reference.hpp>
#include <hv/trace.hpp>

#include <cstddef>
#include <cstdint>
#include <stdexcept>
#include <string>
#include <string_view>

namespace hv {

/// Bytes of a std::string_view object on the reference platform: _M_len, then _M_str.
inline constexpr std::size_t string_view_bytes = reference_size<std::size_t> + pointer_bytes;

/// A view of chars another object owns: where they start, and how many there are.
class string_view {
public:
    /// `std::string_view sv = s;`: s's conversion to string_view, which copies no char. _M_str
    /// is s.data() and _M_len is s.size().
    explicit string_view(const string& s)
        : chars_{s.terminated().data(), s.size()}, block_{s.block_id()} {
        trace::emit(trace::kind::call, {{"function", "string_view"},
                                        {"object_bytes", wide(string_view_bytes)},
                                        {"block", block_},
                                        {"index", wide(start_)},
                                        {"size", wide(chars_.size())}});
    }

    [[nodiscard]] std::size_t size() const noexcept { return chars_.size(); }
    /// The block _M_str points into, as the trace numbers the string's blocks.
    [[nodiscard]] std::int64_t block() const noexcept { return block_; }
    /// Where _M_str points: the index of the view's first char in that block.
    [[nodiscard]] std::size_t start() const noexcept { return start_; }

    /// Moves the start forward `n` chars: _M_str += n and _M_len -= n, nothing copied.
    /// std::string_view leaves `n` past the size undefined; the model refuses it.
    void remove_prefix(std::size_t n) {
        if (n > size()) {
            throw std::out_of_range("remove_prefix past the size is undefined behaviour");
        }
        chars_.remove_prefix(n);
        start_ += n;
        moved();
    }

    /// Moves the end back `n` chars: _M_len -= n, nothing copied.
    /// std::string_view leaves `n` past the size undefined; the model refuses it.
    void remove_suffix(std::size_t n) {
        if (n > size()) {
            throw std::out_of_range("remove_suffix past the size is undefined behaviour");
        }
        chars_.remove_suffix(n);
        moved();
    }

    /// `sv[i]`: reads the char at _M_str + i, in the string's block, with no check. Unlike a
    /// string, a view has no '\0' after its last char, so sv[sv.size()] is undefined too, and
    /// the model refuses it. Reading through a view whose string has moved is the caller's to
    /// refuse: the view cannot know.
    [[nodiscard]] char operator[](std::size_t i) const {
        if (i >= size()) {
            throw std::out_of_range("sv[i] at or past the size is undefined behaviour");
        }
        const char c = chars_[i];
        trace::emit(trace::kind::visit,
                    {{"block", block_},
                     {"index", wide(start_ + i)},
                     {"value", static_cast<std::int64_t>(static_cast<unsigned char>(c))}});
        return c;
    }

private:
    static std::int64_t wide(std::size_t n) { return static_cast<std::int64_t>(n); }

    // _M_str and _M_len changed: one step, with where the view now starts and how long it is.
    void moved() const {
        trace::emit(trace::kind::link,
                    {{"block", block_}, {"index", wide(start_)}, {"size", wide(size())}});
    }

    // _M_str and _M_len, which is all a std::string_view holds; the block and the index are
    // _M_str as the trace numbers addresses.
    std::string_view chars_;
    std::int64_t block_ = 0;
    std::size_t start_ = 0;
};

} // namespace hv
