#pragma once

/// @file
/// hv::array models std::array from libstdc++ 16 (<array>): a struct whose only member is the
/// built-in array _M_elems, so the elements live inside the object, wherever it is, and no heap
/// allocation ever happens. The size is part of the type and never changes. Every element read,
/// write and bounds check is one trace event, so one step.

#include <hv/reference.hpp>
#include <hv/trace.hpp>

#include <array>
#include <cstddef>
#include <cstdint>
#include <span>
#include <stdexcept>
#include <string>
#include <type_traits>

namespace hv {

/// Bytes of a std::array<T, N> on the reference platform: the elements and nothing else.
template <typename T, std::size_t N>
inline constexpr std::size_t array_bytes = N * reference_size<T>;

/// A fixed-size array of `N` elements stored inline, value-initialized as `std::array<T, N> a{};`.
template <typename T, std::size_t N>
    requires(reference_size<T> > 0 && std::is_trivially_copyable_v<T> && N > 0)
class array {
public:
    array() {
        trace::emit(trace::kind::call, {{"function", "array"},
                                        {"size", wide(N)},
                                        {"element_bytes", wide(reference_size<T>)},
                                        {"object_bytes", wide(array_bytes<T, N>)}});
    }

    [[nodiscard]] static constexpr std::size_t size() noexcept { return N; }
    [[nodiscard]] std::span<const T, N> elements() const noexcept { return elems_; }

    /// `a[i]`: reads element `i` with no check. Past the end std::array leaves it undefined
    /// behaviour; the model refuses.
    [[nodiscard]] T operator[](std::size_t i) const {
        if (i >= N) {
            throw std::out_of_range("a[i] past the end of a std::array is undefined behaviour");
        }
        trace::emit(trace::kind::visit, {{"index", wide(i)}, {"value", wide(elems_.at(i))}});
        return elems_.at(i);
    }

    /// `a[i] = value`: writes element `i` with no check, refused past the end as for a read.
    void assign(std::size_t i, const T& value) {
        if (i >= N) {
            throw std::out_of_range("a[i] past the end of a std::array is undefined behaviour");
        }
        elems_.at(i) = value;
        trace::emit(trace::kind::write, {{"index", wide(i)}, {"value", wide(value)}});
    }

    /// Reads element `i` after checking it against the size, as libstdc++ does: past the end it
    /// throws std::out_of_range instead of reading.
    [[nodiscard]] T at(std::size_t i) const {
        trace::emit(trace::kind::compare,
                    {{"index", wide(i)}, {"size", wide(N)}, {"in_range", i < N}});
        if (i >= N) {
            throw std::out_of_range("array::at: __n (which is " + std::to_string(i) +
                                    ") >= _Nm (which is " + std::to_string(N) + ")");
        }
        trace::emit(trace::kind::visit, {{"index", wide(i)}, {"value", wide(elems_.at(i))}});
        return elems_.at(i);
    }

    /// The first element, `*begin()`.
    [[nodiscard]] T front() const {
        trace::emit(trace::kind::visit, {{"index", wide(0)}, {"value", wide(elems_.front())}});
        return elems_.front();
    }

    /// The last element, `_M_elems[N - 1]`.
    [[nodiscard]] T back() const {
        trace::emit(trace::kind::visit, {{"index", wide(N - 1)}, {"value", wide(elems_.back())}});
        return elems_.back();
    }

    /// Writes `value` into every element, first to last: std::fill_n(begin(), size(), value).
    void fill(const T& value) {
        for (std::size_t i = 0; i < N; ++i) {
            elems_.at(i) = value;
            trace::emit(trace::kind::write, {{"index", wide(i)}, {"value", wide(value)}});
        }
    }

private:
    static std::int64_t wide(std::integral auto n) { return static_cast<std::int64_t>(n); }

    std::array<T, N> elems_{};
};

} // namespace hv
