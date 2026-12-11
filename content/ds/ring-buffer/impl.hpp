#pragma once

/// @file
/// hv::ring_buffer is a fixed-capacity first-in, first-out queue in one array: the index of the
/// oldest element and a count are all it keeps, so a push writes one cell past the newest and a
/// pop moves the head on one cell. Both indices wrap from the last cell back to cell 0, which is
/// how the array is reused without moving anything. Every write and pop is one trace event, so one
/// step. It is not a std:: container; boost::circular_buffer and the queues of low-latency code
/// work the same way.

#include <hv/reference.hpp>
#include <hv/trace.hpp>

#include <array>
#include <cstddef>
#include <cstdint>
#include <stdexcept>
#include <type_traits>
#include <vector>

namespace hv {

/// Bytes of an hv::ring_buffer<T, Capacity> on the reference platform: the array of cells, then
/// the head index and the count, each a std::size_t.
template <typename T, std::size_t Capacity>
inline constexpr std::size_t ring_buffer_bytes =
    Capacity * reference_size<T> + 2 * reference_size<std::size_t>;

/// A queue of at most `Capacity` elements, stored inline: no heap allocation ever happens.
template <typename T, std::size_t Capacity>
    requires(reference_size<T> > 0 && std::is_trivially_copyable_v<T> && Capacity > 0)
class ring_buffer {
public:
    ring_buffer() {
        trace::emit(trace::kind::call, {{"function", "ring_buffer"},
                                        {"capacity", wide(Capacity)},
                                        {"element_bytes", wide(reference_size<T>)},
                                        {"object_bytes", wide(ring_buffer_bytes<T, Capacity>)}});
    }

    [[nodiscard]] static constexpr std::size_t capacity() noexcept { return Capacity; }
    [[nodiscard]] std::size_t size() const noexcept { return count_; }
    [[nodiscard]] std::size_t head() const noexcept { return head_; }
    [[nodiscard]] bool empty() const noexcept { return count_ == 0; }
    [[nodiscard]] bool full() const noexcept { return count_ == Capacity; }

    /// The elements from oldest to newest, the order pop() gives them back.
    [[nodiscard]] std::vector<T> elements() const {
        std::vector<T> out;
        out.reserve(count_);
        for (std::size_t i = 0; i < count_; ++i) {
            out.push_back(cells_.at((head_ + i) % Capacity));
        }
        return out;
    }

    /// Writes `value` into the cell after the newest element, wrapping past the last cell to 0.
    /// A full buffer has no such cell: writing anyway would overwrite the oldest element, so the
    /// model refuses.
    void push(const T& value) {
        if (full()) {
            throw std::length_error("push() on a full ring buffer would overwrite the oldest");
        }
        std::size_t tail = head_ + count_;
        if (tail >= Capacity) {
            tail -= Capacity;
        }
        cells_.at(tail) = value;
        trace::emit(trace::kind::write, {{"index", wide(tail)}, {"value", wide(value)}});
        ++count_;
    }

    /// Removes and returns the oldest element. Its cell keeps the old value until a push writes
    /// over it; it is simply no longer counted.
    T pop() {
        if (empty()) {
            throw std::out_of_range("pop() on an empty ring buffer has nothing to remove");
        }
        const T value = cells_.at(head_);
        trace::emit(trace::kind::pop, {{"index", wide(head_)}, {"value", wide(value)}});
        ++head_;
        if (head_ == Capacity) {
            head_ = 0;
        }
        --count_;
        return value;
    }

private:
    static std::int64_t wide(std::integral auto n) { return static_cast<std::int64_t>(n); }

    std::array<T, Capacity> cells_{};
    std::size_t head_ = 0;
    std::size_t count_ = 0;
};

} // namespace hv
