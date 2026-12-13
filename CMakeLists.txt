cmake_minimum_required(VERSION 4.0)
project(heapview LANGUAGES CXX)

# Global, so Catch2 is built with the same standard and enables its std::string_view support.
set(CMAKE_CXX_STANDARD 23)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)
# No C++ modules yet; scanning adds GCC-only flags that clang-tidy rejects.
set(CMAKE_CXX_SCAN_FOR_MODULES OFF)

# Every Heapview target links this: warnings as errors, and repository-relative
# file names in std::source_location, which the trace turns into GitHub links (ADR 0002).
add_library(hv_options INTERFACE)
target_compile_options(hv_options INTERFACE
    -Wall -Wextra -Wpedantic -Wconversion -Wshadow -Werror
    "-ffile-prefix-map=${PROJECT_SOURCE_DIR}/=")

include(CTest)
if(BUILD_TESTING)
    include(FetchContent)
    FetchContent_Declare(Catch2
        URL https://github.com/catchorg/Catch2/archive/refs/tags/v3.16.1.tar.gz
        URL_HASH SHA256=d16bd1b8b2364918bd472cb216394acb93bde6784890df0d91bccfb3f28d777d
        SYSTEM)
    FetchContent_MakeAvailable(Catch2)
    list(APPEND CMAKE_MODULE_PATH "${catch2_SOURCE_DIR}/extras")
    include(Catch)
endif()

add_subdirectory(engine/trace)
add_subdirectory(engine/calls)
add_subdirectory(content/ds/vector)
add_subdirectory(content/ds/hash-set)
add_subdirectory(content/ds/ring-buffer)
add_subdirectory(content/ds/array)
add_subdirectory(content/ds/string)
add_subdirectory(content/ds/string-view)
add_subdirectory(engine/wasm)
