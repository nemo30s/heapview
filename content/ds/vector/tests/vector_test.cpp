#include "content/ds/vector/examples/calls.hpp"
#include "content/ds/vector/impl.hpp"

#include <hv/trace.hpp>

#include <catch2/catch_test_macros.hpp>
#include <catch2/generators/catch_generators.hpp>

#include <algorithm>
#include <array>
#include <cstddef>
#include <cstdint>
#include <cstdlib>
#include <filesystem>
#include <fstream>
#include <ranges>
#include <source_location>
#include <sstream>
#include <stdexcept>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

namespace {

using hv::trace::kind;

// The model's sizes are those of the reference platform; check them where this is it.
#if defined(__GLIBCXX__) && defined(__x86_64__)
static_assert(sizeof(std::vector<int>) == hv::vector_header_bytes);
static_assert(sizeof(int) == hv::reference_size<int>);
#endif

std::string read_file(const std::filesystem::path& path) {
    std::ifstream in{path};
    std::ostringstream text;
    text << in.rdbuf();
    return text.str();
}

std::vector<std::string_view> kinds(const hv::trace::session& s) {
    std::vector<std::string_view> names;
    for (const auto& e : s.events()) {
        names.push_back(hv::trace::name(e.kind));
    }
    return names;
}

} // namespace

TEST_CASE("push_back grows size and capacity exactly as std::vector does") {
#if !defined(__GLIBCXX__)
    SKIP("hv::vector models libstdc++; this build uses another standard library");
#endif
    std::vector<int> real;
    hv::vector<int> model;
    for (int i = 0; i < 1000; ++i) {
        real.push_back(i);
        model.push_back(i);
        REQUIRE(model.size() == real.size());
        REQUIRE(model.capacity() == real.capacity());
    }
    CHECK(std::ranges::equal(model.elements(), real));
}

TEST_CASE("reserve allocates exactly what std::vector does, and growth continues from there") {
#if !defined(__GLIBCXX__)
    SKIP("hv::vector models libstdc++; this build uses another standard library");
#endif
    std::vector<int> real;
    hv::vector<int> model;
    for (const int n : {3, 2, 10}) {
        real.reserve(static_cast<std::size_t>(n));
        model.reserve(static_cast<std::size_t>(n));
        REQUIRE(model.capacity() == real.capacity());
        real.push_back(n);
        model.push_back(n);
    }
    for (int i = 0; i < 40; ++i) {
        real.push_back(i);
        model.push_back(i);
        REQUIRE(model.capacity() == real.capacity());
    }
    CHECK(std::ranges::equal(model.elements(), real));
}

TEST_CASE("a reallocation allocates, writes the new element, relocates, frees, then relinks") {
    const hv::trace::session s;
    hv::vector<int> v;
    v.push_back(1);
    v.push_back(2);
    v.push_back(3);
    v.push_back(4);
    using namespace std::string_view_literals;
    CHECK(kinds(s) == std::vector{
                          "call"sv, // vector()
                          "alloc"sv,
                          "write"sv,
                          "link"sv, // capacity 1
                          "alloc"sv,
                          "write"sv,
                          "move"sv,
                          "free"sv,
                          "link"sv, // capacity 2
                          "alloc"sv,
                          "write"sv,
                          "move"sv,
                          "move"sv,
                          "free"sv,
                          "link"sv,  // 4
                          "write"sv, // room to spare
                      });
    const auto& grow = s.events()[9];
    CHECK(grow.data ==
          std::vector<std::pair<std::string, hv::trace::value>>{{"block", std::int64_t{3}},
                                                                {"capacity", std::int64_t{4}},
                                                                {"bytes", std::int64_t{16}}});
}

TEST_CASE("reserve past the capacity relocates without writing, and below it does nothing") {
    const hv::trace::session s;
    hv::vector<int> v;
    v.push_back(7);
    v.reserve(1);
    const auto before = s.events().size();
    v.reserve(5);
    CHECK(v.capacity() == 5);
    CHECK(std::ranges::equal(v.elements(), std::array{7}));
    using namespace std::string_view_literals;
    const auto all = kinds(s);
    CHECK(std::vector(all.begin() + static_cast<std::ptrdiff_t>(before), all.end()) ==
          std::vector{"alloc"sv, "move"sv, "free"sv, "link"sv});
}

TEST_CASE("pop_back, clear, resize and shrink_to_fit agree with std::vector at every step") {
#if !defined(__GLIBCXX__)
    SKIP("hv::vector models libstdc++; this build uses another standard library");
#endif
    std::vector<int> real;
    hv::vector<int> model;
    // A fixed linear congruential sequence picks each call and its argument.
    std::uint64_t state = 1;
    const auto next = [&state](std::uint64_t bound) {
        state = (state * 6364136223846793005U) + 1442695040888963407U;
        return (state >> 33U) % bound;
    };
    for (int i = 0; i < 3000; ++i) {
        CAPTURE(i);
        switch (next(10)) {
        case 0:
        case 1:
        case 2:
            real.push_back(i);
            model.push_back(i);
            break;
        case 3:
        case 4:
            if (!real.empty()) {
                real.pop_back();
                model.pop_back();
            }
            break;
        case 5: {
            const auto n = static_cast<std::size_t>(next(3 * real.size() + 4));
            real.resize(n);
            model.resize(n);
            break;
        }
        case 6:
            real.shrink_to_fit();
            model.shrink_to_fit();
            break;
        case 7: {
            const auto n = static_cast<std::size_t>(next(2 * real.capacity() + 4));
            real.reserve(n);
            model.reserve(n);
            break;
        }
        case 8:
            if (next(8) == 0) {
                real.clear();
                model.clear();
            }
            break;
        default:
            break;
        }
        REQUIRE(model.size() == real.size());
        REQUIRE(model.capacity() == real.capacity());
        REQUIRE(std::ranges::equal(model.elements(), real));
    }
}

TEST_CASE("pop_back and clear move the end back in one step and keep the block") {
    const hv::trace::session s;
    hv::vector<int> v;
    v.reserve(4);
    v.push_back(5);
    v.push_back(6);
    v.push_back(7);
    const auto before = s.events().size();
    v.pop_back();
    v.clear();
    v.clear(); // already empty: nothing happens
    CHECK(v.capacity() == 4);
    using data = std::vector<std::pair<std::string, hv::trace::value>>;
    const auto& e = s.events();
    REQUIRE(e.size() == before + 2);
    CHECK(e[before].data == data{{"block", std::int64_t{1}},
                                 {"index", std::int64_t{2}},
                                 {"count", std::int64_t{1}},
                                 {"value", std::int64_t{7}}});
    CHECK(e[before + 1].data ==
          data{{"block", std::int64_t{1}}, {"index", std::int64_t{0}}, {"count", std::int64_t{2}}});
    CHECK_THROWS_AS(v.pop_back(), std::out_of_range);
}

TEST_CASE("resize past the capacity grows by the size or the elements added, if more") {
    const hv::trace::session s;
    hv::vector<int> v;
    v.reserve(4);
    for (const int x : {1, 2, 3}) {
        v.push_back(x);
    }
    const auto before = s.events().size();
    v.resize(5); // 2 more with room for 1: 3 + max(3, 2) = 6
    CHECK(v.capacity() == 6);
    CHECK(std::ranges::equal(v.elements(), std::array{1, 2, 3, 0, 0}));
    v.resize(20); // 15 more: 5 + max(5, 15) = 20, not a doubling
    CHECK(v.capacity() == 20);
    using namespace std::string_view_literals;
    const auto all = kinds(s);
    CHECK(std::vector(all.begin() + static_cast<std::ptrdiff_t>(before),
                      all.begin() + static_cast<std::ptrdiff_t>(before) + 8) ==
          std::vector{"alloc"sv, "write"sv, "write"sv, "move"sv, "move"sv, "move"sv, "free"sv,
                      "link"sv});
}

TEST_CASE("shrink_to_fit swaps in an exact block, then frees the old one") {
    const hv::trace::session s;
    hv::vector<int> v;
    v.reserve(8);
    v.push_back(4);
    v.push_back(9);
    auto before = s.events().size();
    v.shrink_to_fit();
    CHECK(v.capacity() == 2);
    using namespace std::string_view_literals;
    auto all = kinds(s);
    CHECK(std::vector(all.begin() + static_cast<std::ptrdiff_t>(before), all.end()) ==
          std::vector{"alloc"sv, "move"sv, "move"sv, "link"sv, "free"sv});
    v.clear();
    before = s.events().size();
    v.shrink_to_fit(); // nothing to keep: no new block, only the free
    CHECK(v.capacity() == 0);
    all = kinds(s);
    CHECK(std::vector(all.begin() + static_cast<std::ptrdiff_t>(before), all.end()) ==
          std::vector{"free"sv});
}

TEST_CASE("typed calls run on the model, and pop_back on an empty vector stops the run") {
    const hv::trace::session s;
    REQUIRE_FALSE(
        hv::vector_examples::run_calls("v.push_back(1); v.clear(); v.shrink_to_fit(); v.clear();"));
    using namespace std::string_view_literals;
    CHECK(kinds(s) == std::vector{"call"sv,                                 // vector()
                                  "call"sv, "alloc"sv, "write"sv, "link"sv, // push_back(1)
                                  "call"sv, "pop"sv,                        // clear()
                                  "call"sv, "free"sv,                       // shrink_to_fit()
                                  "call"sv});                               // clear(): nothing
    CHECK(hv::vector_examples::run_calls("v.push_back(1); v.pop_back(); v.pop_back();") ==
          hv::calls::error{.message = "v is empty here, and pop_back() on an empty vector is "
                                      "undefined behaviour in C++, so the run stops.",
                           .where = {.from = 30, .to = 42}});
}

// The programs the page draws, as in visual.ts, each checked against a snapshot that the visual's
// tests replay. After an intended change to the events, rerun with HV_UPDATE_SNAPSHOTS=1 and
// explain the snapshot diff in the pull request.
TEST_CASE("the page's programs match their snapshots") {
    struct example {
        std::string_view program;
        std::string_view file;
    };
    // The default program grows from empty four times. The second shrinks to fit, then resizes
    // past twice the size, then clears.
    const auto [program, file] = GENERATE(
        example{
            "v.push_back(3);\nv.push_back(1);\nv.push_back(4);\nv.push_back(1);\nv.push_back(5);",
            "basic.json"},
        example{
            "v.push_back(3);\nv.push_back(1);\nv.push_back(4);\nv.pop_back();\nv.shrink_to_fit();\n"
            "v.resize(5);\nv.clear();",
            "shrink_resize.json"});
    const hv::trace::session s;
    REQUIRE_FALSE(hv::vector_examples::run_calls(program));

    const auto snapshot =
        std::filesystem::path{std::source_location::current().file_name()}.parent_path() /
        "snapshots" / file;
    if (std::getenv("HV_UPDATE_SNAPSHOTS") != nullptr) {
        std::ofstream{snapshot} << s.json();
    }
    CHECK(read_file(snapshot) == s.json());
}
