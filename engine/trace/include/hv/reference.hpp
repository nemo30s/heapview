#pragma once

/// @file
/// Sizes on the reference platform, x86-64 with libstdc++ 16, that models report in their traces.
/// A model never uses sizeof, which differs in WebAssembly, where pointers are 4 bytes; each
/// topic's tests check these against the real sizes where the build is the reference platform.

#include <cstddef>

namespace hv {

/// Bytes of one `T` on the reference platform; 0 for types no model supports yet.
template <typename T> inline constexpr std::size_t reference_size = 0;
template <> inline constexpr std::size_t reference_size<int> = 4;
template <> inline constexpr std::size_t reference_size<std::size_t> = 8;

/// Bytes of a pointer on the reference platform.
inline constexpr std::size_t pointer_bytes = 8;

} // namespace hv
