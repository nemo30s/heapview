#pragma once

/// @file
/// hv::vector models std::vector from libstdc++ 16 (bits/vector.tcc) and records what it does:
/// every allocation, element write, relocation, removal and free is one trace event, so one step.
/// Calls that change nothing in memory, such as reserve below the capacity, record nothing.

#include <hv/reference.hpp>
#include <hv/trace.hpp>

#include <algorithm>
#include <cstddef>
#include <cstdint>
#include <span>
#include <stdexcept>
#include <type_traits>
#include <utility>
#include <vector>

namespace hv {

/// Bytes of a std::vector object on the reference platform: libstdc++ keeps three pointers,
/// _M_start, _M_finish and _M_end_of_storage.
inline constexpr std::size_t vector_header_bytes = 3 * pointer_bytes;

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

    /// Removes the last element: _M_finish moves back one; destroying an int does nothing.
    /// std::vector leaves pop_back on an empty vector undefined; the model refuses it.
    void pop_back() {
        if (size_ == 0) {
            throw std::out_of_range("pop_back() on an empty vector is undefined behaviour");
        }
        --size_;
        trace::emit(trace::kind::pop, {{"block", storage_.id},
                                       {"index", wide(size_)},
                                       {"count", std::int64_t{1}},
                                       {"value", wide(storage_.cells[size_])}});
    }

    /// Removes every element and keeps the block: _M_erase_at_end(_M_start).
    void clear() { erase_at_end(0); }

    /// Grows with zeros or shrinks to `n` elements. Growing past the capacity is libstdc++'s
    /// _M_default_append, whose _M_check_len(n - size) gives the size plus the larger of the size
    /// and the elements added, so resize can more than double; shrinking is _M_erase_at_end.
    void resize(std::size_t n) {
        if (n < size_) {
            erase_at_end(n);
            return;
        }
        const std::size_t added = n - size_;
        if (added <= capacity() - size_) {
            write_zeros(storage_, n);
            size_ = n;
            return;
        }
        block next = allocate(size_ + std::max(size_, added));
        write_zeros(next, n);
        relocate_into(next);
        size_ = n;
        replace_with(std::move(next));
    }

    /// Gives back spare capacity, as libstdc++'s __shrink_to_fit_aux does: build a vector of
    /// exactly size() elements, swap it in, then free the old block when the temporary goes. An
    /// empty vector allocates nothing and is left with no block.
    void shrink_to_fit() {
        if (capacity() == size_) {
            return;
        }
        block next = size_ == 0 ? block{} : allocate(size_);
        relocate_into(next);
        block old = std::exchange(storage_, std::move(next));
        if (storage_.id != 0) {
            trace::emit(
                trace::kind::link,
                {{"block", storage_.id}, {"size", wide(size_)}, {"capacity", wide(capacity())}});
        }
        trace::emit(trace::kind::free, {{"block", old.id},
                                        {"capacity", wide(old.cells.size())},
                                        {"bytes", wide(old.cells.size() * reference_size<T>)}});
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

    // _M_erase_at_end: _M_finish moves back to `n`. One step however many elements go, because
    // ints need no destructor calls.
    void erase_at_end(std::size_t n) {
        if (n == size_) {
            return;
        }
        trace::emit(trace::kind::pop,
                    {{"block", storage_.id}, {"index", wide(n)}, {"count", wide(size_ - n)}});
        size_ = n;
    }

    // __uninitialized_default_n_a: value-initialise the cells from the size up to `n`.
    void write_zeros(block& b, std::size_t n) {
        for (std::size_t i = size_; i < n; ++i) {
            b.cells[i] = T{};
            trace::emit(trace::kind::write,
                        {{"block", b.id}, {"index", wide(i)}, {"value", wide(b.cells[i])}});
        }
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
