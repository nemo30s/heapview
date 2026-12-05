#pragma once

/// @file
/// hv::vector models std::vector from libstdc++ 16 (bits/vector.tcc) and records what it does:
/// every allocation, element write, relocation and free is one trace event, so one step.

#include <hv/trace.hpp>

#include <algorithm>
#include <cstddef>
#include <cstdint>
#include <span>
#include <type_traits>
#include <utility>
#include <vector>

namespace hv {

/// Bytes of one element on the reference platform, x86-64. A model never uses sizeof, which is
/// different in WebAssembly; the differential test checks these against the real sizes.
template <typename T> inline constexpr std::size_t reference_size = 0;
template <> inline constexpr std::size_t reference_size<int> = 4;

/// Bytes of a std::vector object on the reference platform: libstdc++ keeps three pointers,
/// _M_start, _M_finish and _M_end_of_storage, of 8 bytes each.
inline constexpr std::size_t vector_header_bytes = std::size_t{3} * 8;

/// A growable array in one contiguous heap block, growing the way libstdc++ 16 grows.
template <typename T>
    requires(reference_size<T> > 0 && std::is_trivially_copyable_v<T>)
class vector {
public:
    vector() {
        trace::emit(trace::kind::call, {{"function", "vector"},
                                        {"header_bytes", wide(vector_header_bytes)},
                                        {"element_bytes", wide(reference_size<T>)}});
    }

    [[nodiscard]] std::size_t size() const noexcept { return size_; }
    [[nodiscard]] std::size_t capacity() const noexcept { return storage_.cells.size(); }
    [[nodiscard]] std::span<const T> elements() const noexcept {
        return std::span{storage_.cells}.first(size_);
    }

    /// Appends `value`. With spare capacity this is one write; without it, libstdc++'s
    /// _M_realloc_append: allocate a larger block, construct the new element in it, relocate the
    /// old elements, free the old block, then point the header at the new one.
    void push_back(const T& value) {
        if (size_ < capacity()) {
            storage_.cells[size_] = value;
            trace::emit(trace::kind::write,
                        {{"block", storage_.id}, {"index", wide(size_)}, {"value", wide(value)}});
            ++size_;
            return;
        }
        // _M_check_len(1): the size plus the larger of the size and one, so 1, 2, 4, 8, ...
        block next = allocate(size_ + std::max(size_, std::size_t{1}));
        next.cells[size_] = value;
        trace::emit(trace::kind::write,
                    {{"block", next.id}, {"index", wide(size_)}, {"value", wide(value)}});
        relocate_into(next);
        ++size_;
        replace_with(std::move(next));
    }

    /// Makes room for `n` elements without changing the size; does nothing if there is room.
    void reserve(std::size_t n) {
        if (n <= capacity()) {
            return;
        }
        block next = allocate(n);
        relocate_into(next);
        replace_with(std::move(next));
    }

private:
    // One heap block. Its cells are a std::vector only so the memory is owned; the model never
    // grows it, and its size is the block's capacity.
    struct block {
        std::vector<T> cells;
        std::int64_t id = 0;
    };

    static std::int64_t wide(std::integral auto n) { return static_cast<std::int64_t>(n); }

    block allocate(std::size_t n) {
        block b{std::vector<T>(n), ++blocks_};
        trace::emit(
            trace::kind::alloc,
            {{"block", b.id}, {"capacity", wide(n)}, {"bytes", wide(n * reference_size<T>)}});
        return b;
    }

    // libstdc++ relocates trivially copyable elements with one memmove; the trace shows the same
    // copy one element at a time, so each gets a step.
    void relocate_into(block& next) {
        for (std::size_t i = 0; i < size_; ++i) {
            next.cells[i] = storage_.cells[i];
            trace::emit(trace::kind::move, {{"from_block", storage_.id},
                                            {"to_block", next.id},
                                            {"index", wide(i)},
                                            {"value", wide(storage_.cells[i])}});
        }
    }

    void replace_with(block next) {
        if (!storage_.cells.empty()) {
            trace::emit(trace::kind::free, {{"block", storage_.id},
                                            {"capacity", wide(capacity())},
                                            {"bytes", wide(capacity() * reference_size<T>)}});
        }
        storage_ = std::move(next);
        trace::emit(
            trace::kind::link,
            {{"block", storage_.id}, {"size", wide(size_)}, {"capacity", wide(capacity())}});
    }

    block storage_;
    std::size_t size_ = 0;
    std::int64_t blocks_ = 0;
};

} // namespace hv
