#pragma once

/// @file
/// hv::string models std::string from libstdc++ 16 (bits/basic_string.h, bits/basic_string.tcc):
/// a 32 B object holding the pointer _M_p, the size _M_string_length, and a 16-byte union that is
/// either the local buffer _M_local_buf, 15 chars and the terminator, or the heap capacity
/// _M_allocated_capacity. Short strings live inside the object; the first char that does not fit
/// moves them to a heap block. A '\0' always follows the last char. Every char written, copied or
/// removed, and every allocation and free, is one trace event, so one step.

#include <hv/reference.hpp>
#include <hv/trace.hpp>

#include <algorithm>
#include <cstddef>
#include <cstdint>
#include <span>
#include <stdexcept>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

namespace hv {

/// Bytes of a std::string object on the reference platform: _M_p, _M_string_length, and the
/// 16-byte union of _M_local_buf and _M_allocated_capacity.
inline constexpr std::size_t string_bytes = 2 * pointer_bytes + 16;

/// Chars that fit in the local buffer, _S_local_capacity: 15, then the terminator.
inline constexpr std::size_t string_local_capacity = 15;

/// A string of chars that keeps up to 15 inside its object and the rest in one heap block,
/// growing the way libstdc++ 16 grows.
class string {
public:
    /// `std::string s = "text";`, or `std::string s;` with no text: _M_construct points _M_p at
    /// the local buffer, copies the chars there and writes the terminator after them. Text longer
    /// than the local buffer goes to a heap block of exactly its size, _M_create(size, 0): an
    /// `alloc` after the call, holding the chars and the terminator.
    explicit string(std::string_view text = {}) {
        trace::emit(trace::kind::call, {{"function", "string"},
                                        {"text", std::string{text}},
                                        {"object_bytes", wide(string_bytes)},
                                        {"local_capacity", wide(string_local_capacity)}});
        if (text.size() > string_local_capacity) {
            storage_ = allocate(text.size());
        }
        std::ranges::copy(text, storage_.cells.begin());
        size_ = text.size();
    }

    [[nodiscard]] std::size_t size() const noexcept { return size_; }
    /// capacity(): _S_local_capacity while local, else _M_allocated_capacity.
    [[nodiscard]] std::size_t capacity() const noexcept { return storage_.cells.size() - 1; }
    /// The block _M_p points at, as the trace numbers it: 0 for the buffer inside the object.
    [[nodiscard]] std::int64_t block_id() const noexcept { return storage_.id; }
    /// _M_is_local(): whether _M_p points at the object's own buffer.
    [[nodiscard]] bool local() const noexcept { return storage_.id == local_id; }
    /// The chars and the terminator after them, c_str() up to and including its '\0'.
    [[nodiscard]] std::span<const char> terminated() const noexcept {
        return std::span{storage_.cells}.first(size_ + 1);
    }

    /// Appends `c`: if it does not fit, _M_mutate moves the chars to a larger block first. Then
    /// the char goes at the old size and _M_set_length writes the terminator after it, one step.
    void push_back(char c) {
        if (size_ + 1 > capacity()) {
            mutate(size_ + 1);
        }
        storage_.cells[size_] = c;
        storage_.cells[size_ + 1] = '\0';
        trace::emit(trace::kind::push,
                    {{"block", storage_.id}, {"index", wide(size_)}, {"value", code(c)}});
        ++size_;
    }

    /// Removes the last char: _M_set_length(size() - 1) writes the terminator over it.
    /// std::string leaves pop_back on an empty string undefined; the model refuses it.
    void pop_back() {
        if (size_ == 0) {
            throw std::out_of_range("pop_back() on an empty string is undefined behaviour");
        }
        --size_;
        const char gone = storage_.cells[size_];
        storage_.cells[size_] = '\0';
        trace::emit(trace::kind::pop, {{"block", storage_.id},
                                       {"index", wide(size_)},
                                       {"count", std::int64_t{1}},
                                       {"value", code(gone)}});
    }

    /// Removes every char and keeps the block: _M_set_length(0) writes the terminator at 0.
    void clear() {
        if (size_ == 0) {
            return;
        }
        trace::emit(trace::kind::pop,
                    {{"block", storage_.id}, {"index", std::int64_t{0}}, {"count", wide(size_)}});
        size_ = 0;
        storage_.cells[0] = '\0';
    }

    /// `s[i]`: reads char `i` with no check. s[s.size()] is the terminator, so reading it is
    /// allowed; past it std::string leaves the read undefined, and the model refuses.
    [[nodiscard]] char operator[](std::size_t i) const {
        if (i > size_) {
            throw std::out_of_range("s[i] past the terminator is undefined behaviour");
        }
        trace::emit(
            trace::kind::visit,
            {{"block", storage_.id}, {"index", wide(i)}, {"value", code(storage_.cells[i])}});
        return storage_.cells[i];
    }

    /// `s[i] = c`: writes char `i` with no check. Only '\0' may be written over the terminator;
    /// anything else there, or past it, is undefined behaviour, and the model refuses.
    void assign(std::size_t i, char c) {
        if (i > size_ || (i == size_ && c != '\0')) {
            throw std::out_of_range("s[i] = c at or past the terminator is undefined behaviour");
        }
        storage_.cells[i] = c;
        trace::emit(trace::kind::write,
                    {{"block", storage_.id}, {"index", wide(i)}, {"value", code(c)}});
    }

    /// Makes room for `n` chars; does nothing if there is room. libstdc++ asks _M_create for `n`,
    /// which may round it up to double the old capacity, then copies the chars and the terminator.
    void reserve(std::size_t n) {
        if (n <= capacity()) {
            return;
        }
        block next = allocate(create_capacity(n, capacity()));
        copy_into(next, size_ + 1);
        replace_with(std::move(next));
    }

    /// Gives back spare capacity, as libstdc++'s reserve() does: a heap string short enough for
    /// the local buffer moves back into the object; a longer one with room to spare moves to a
    /// block of exactly its size. A local string stays as it is.
    void shrink_to_fit() {
        if (local()) {
            return;
        }
        if (size_ <= string_local_capacity) {
            block inside = local_block();
            copy_into(inside, size_ + 1);
            replace_with(std::move(inside));
        } else if (size_ < capacity()) {
            block next = allocate(size_);
            copy_into(next, size_ + 1);
            replace_with(std::move(next));
        }
    }

private:
    // The chars and their terminator: the local buffer, block 0, or a heap block numbered from 1.
    // Its cells are a std::vector only so the memory is owned; the model never grows it, and its
    // size is the capacity plus one for the terminator.
    struct block {
        std::vector<char> cells;
        std::int64_t id = 0;
    };

    static constexpr std::int64_t local_id = 0;

    static std::int64_t wide(std::integral auto n) { return static_cast<std::int64_t>(n); }
    // A char as its code, 0 to 255, the way the page reads it.
    static std::int64_t code(char c) { return static_cast<unsigned char>(c); }

    static block local_block() {
        return block{.cells = std::vector<char>(string_local_capacity + 1), .id = local_id};
    }

    // _M_create: a capacity above the old one but under double it becomes double it.
    static std::size_t create_capacity(std::size_t n, std::size_t old) {
        return n > old && n < 2 * old ? 2 * old : n;
    }

    // _M_create's allocation: the capacity plus one char for the terminator.
    block allocate(std::size_t capacity) {
        block b{.cells = std::vector<char>(capacity + 1), .id = ++blocks_};
        trace::emit(trace::kind::alloc,
                    {{"block", b.id}, {"capacity", wide(capacity)}, {"bytes", wide(capacity + 1)}});
        return b;
    }

    // _M_mutate(size(), 0, nullptr, 1): a block of _M_create(size() + 1, capacity()) chars, with
    // the chars but not the terminator copied over; the caller writes the new char and the '\0'.
    void mutate(std::size_t n) {
        block next = allocate(create_capacity(n, capacity()));
        copy_into(next, size_);
        replace_with(std::move(next));
    }

    // _S_copy is one memcpy; the trace shows it one char at a time, so each gets a step.
    void copy_into(block& next, std::size_t count) {
        for (std::size_t i = 0; i < count; ++i) {
            next.cells[i] = storage_.cells[i];
            trace::emit(trace::kind::copy, {{"from_block", storage_.id},
                                            {"to_block", next.id},
                                            {"index", wide(i)},
                                            {"value", code(storage_.cells[i])}});
        }
    }

    // _M_dispose frees a heap block and leaves the local buffer, which is part of the object;
    // then _M_data points _M_p at the new chars and _M_capacity fills the union.
    void replace_with(block next) {
        if (!local()) {
            trace::emit(trace::kind::free, {{"block", storage_.id},
                                            {"capacity", wide(capacity())},
                                            {"bytes", wide(storage_.cells.size())}});
        }
        storage_ = std::move(next);
        trace::emit(
            trace::kind::link,
            {{"block", storage_.id}, {"size", wide(size_)}, {"capacity", wide(capacity())}});
    }

    block storage_ = local_block();
    std::size_t size_ = 0;
    std::int64_t blocks_ = 0;
};

} // namespace hv
