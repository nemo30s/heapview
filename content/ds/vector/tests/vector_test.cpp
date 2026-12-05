#include "content/ds/vector/examples/basic.hpp"
#include "content/ds/vector/impl.hpp"

#include <hv/trace.hpp>

#include <catch2/catch_test_macros.hpp>

#include <algorithm>
#include <array>
#include <cstdlib>
#include <filesystem>
#include <fstream>
#include <ranges>
#include <source_location>
#include <sstream>
#include <string>
#include <string_view>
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

TEST_CASE("the basic example's trace matches its snapshot") {
    const hv::trace::session s;
    const std::array values{3, 1, 4, 1, 5};
    hv::vector_examples::push_back_all(values);

    const auto snapshot =
        std::filesystem::path{std::source_location::current().file_name()}.parent_path() /
        "snapshots" / "basic.json";
    // After an intended change to the events, rerun with HV_UPDATE_SNAPSHOTS=1 and explain the
    // snapshot diff in the pull request.
    if (std::getenv("HV_UPDATE_SNAPSHOTS") != nullptr) {
        std::ofstream{snapshot} << s.json();
    }
    CHECK(read_file(snapshot) == s.json());
}
