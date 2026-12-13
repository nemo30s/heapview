#include "content/ds/string/examples/calls.hpp"
#include "content/ds/string/impl.hpp"

#include <hv/calls.hpp>
#include <hv/trace.hpp>

#include <catch2/catch_test_macros.hpp>
#include <catch2/generators/catch_generators.hpp>

#include <algorithm>
#include <cstddef>
#include <cstdint>
#include <cstdlib>
#include <filesystem>
#include <fstream>
#include <source_location>
#include <sstream>
#include <stdexcept>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

namespace {

using namespace std::string_view_literals;
using data = std::vector<std::pair<std::string, hv::trace::value>>;

// The model's sizes are those of the reference platform; check them where this is it.
#if defined(__GLIBCXX__) && defined(__x86_64__)
static_assert(sizeof(std::string) == hv::string_bytes);
#endif
static_assert(hv::string_bytes == 32);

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

// The same chars, the same '\0' after them, the same size and the same capacity.
bool same(const hv::string& model, const std::string& real) {
    return std::ranges::equal(model.terminated(),
                              std::string_view{real.c_str(), real.size() + 1}) &&
           model.size() == real.size() && model.capacity() == real.capacity();
}

} // namespace

TEST_CASE("every call leaves the chars, size and capacity std::string has") {
#if !defined(__GLIBCXX__)
    SKIP("hv::string models libstdc++; this build uses another standard library");
#endif
    std::string real{"Hello"};
    hv::string model{"Hello"};
    REQUIRE(same(model, real));
    // A fixed walk through every call, long enough to grow past the local buffer several times
    // and to shrink back into it.
    for (int round = 0; round < 2000; ++round) {
        const auto c = static_cast<char>('a' + (round * 7) % 26);
        switch ((round * 5 + round / 3) % 11) {
        case 0:
            if (!real.empty()) {
                real.pop_back();
                model.pop_back();
            }
            break;
        case 1:
            if (!real.empty()) {
                const std::size_t i = static_cast<std::size_t>(round) % real.size();
                real[i] = c;
                model.assign(i, c);
            }
            REQUIRE(model[real.size()] == '\0');
            break;
        case 2:
            if (round % 4 == 0) {
                const auto n = static_cast<std::size_t>((round * 13) % 90);
                real.reserve(n);
                model.reserve(n);
            }
            break;
        case 3:
            if (round % 6 == 0) {
                real.shrink_to_fit();
                model.shrink_to_fit();
            }
            break;
        case 4:
            if (round % 50 == 0) {
                real.clear();
                model.clear();
            }
            break;
        default:
            real.push_back(c);
            model.push_back(c);
            break;
        }
        REQUIRE(same(model, real));
    }
}

TEST_CASE("growth past the local buffer follows _M_create: at least double the old capacity") {
#if !defined(__GLIBCXX__)
    SKIP("hv::string models libstdc++; this build uses another standard library");
#endif
    std::string real;
    hv::string model;
    std::vector<std::size_t> capacities{model.capacity()};
    for (int i = 0; i < 1000; ++i) {
        real.push_back('x');
        model.push_back('x');
        REQUIRE(same(model, real));
        if (model.capacity() != capacities.back()) {
            capacities.push_back(model.capacity());
        }
    }
    CHECK(capacities == std::vector<std::size_t>{15, 30, 60, 120, 240, 480, 960, 1920});
    for (const std::size_t n : {std::size_t{2000}, std::size_t{2001}, std::size_t{9000}}) {
        real.reserve(n);
        model.reserve(n);
        REQUIRE(same(model, real));
    }
}

TEST_CASE("text too long for the object starts in a heap block of exactly its size") {
    const hv::trace::session s;
    const hv::string model{"sixteen chars!!!"};
    CHECK_FALSE(model.local());
    CHECK(model.block_id() == 1);
    CHECK(model.capacity() == 16);
    CHECK(std::string_view{model.terminated().data(), 17} == "sixteen chars!!!\0"sv);
    CHECK(kinds(s) == std::vector{"call"sv, "alloc"sv});
    CHECK(s.events()[1].data == data{{"block", std::int64_t{1}},
                                     {"capacity", std::int64_t{16}},
                                     {"bytes", std::int64_t{17}}});
#if defined(__GLIBCXX__)
    const std::string real{"sixteen chars!!!"};
    CHECK(same(model, real));
#endif
}

TEST_CASE("the 16th char moves the chars out of the object into a heap block") {
    const hv::trace::session s;
    hv::string str{"abcdefghijklmno"};
    REQUIRE(str.local());
    str.push_back('p');
    CHECK_FALSE(str.local());
    CHECK(str.capacity() == 30);
    std::vector<std::string_view> expected{"call"sv, "alloc"sv};
    expected.insert(expected.end(), 15, "copy"sv);
    expected.insert(expected.end(), {"link"sv, "push"sv});
    CHECK(kinds(s) == expected);
    CHECK(s.events()[1].data == data{{"block", std::int64_t{1}},
                                     {"capacity", std::int64_t{30}},
                                     {"bytes", std::int64_t{31}}});
    CHECK(s.events()[2].data == data{{"from_block", std::int64_t{0}},
                                     {"to_block", std::int64_t{1}},
                                     {"index", std::int64_t{0}},
                                     {"value", std::int64_t{'a'}}});
    CHECK(s.events()[17].data == data{{"block", std::int64_t{1}},
                                      {"size", std::int64_t{15}},
                                      {"capacity", std::int64_t{30}}});
    CHECK(s.events()[18].data == data{{"block", std::int64_t{1}},
                                      {"index", std::int64_t{15}},
                                      {"value", std::int64_t{'p'}}});
    CHECK(str.terminated().back() == '\0');
}

TEST_CASE("shrink_to_fit moves a short heap string back into the object and frees the block") {
    hv::string str{"abcdefghijklmno"};
    str.push_back('p');
    str.pop_back();
    const hv::trace::session s;
    str.shrink_to_fit();
    CHECK(str.local());
    CHECK(str.capacity() == 15);
    std::vector<std::string_view> expected(16, "copy"sv);
    expected.insert(expected.end(), {"free"sv, "link"sv});
    CHECK(kinds(s) == expected);
    CHECK(s.events()[15].data == data{{"from_block", std::int64_t{1}},
                                      {"to_block", std::int64_t{0}},
                                      {"index", std::int64_t{15}},
                                      {"value", std::int64_t{0}}});
    CHECK(s.events()[16].data == data{{"block", std::int64_t{1}},
                                      {"capacity", std::int64_t{30}},
                                      {"bytes", std::int64_t{31}}});
    str.shrink_to_fit();
    CHECK(s.events().size() == 18);
}

TEST_CASE("the terminator can be read with [], and the model refuses what C++ leaves undefined") {
    const hv::trace::session s;
    hv::string str{"hi"};
    CHECK(str[2] == '\0');
    CHECK_THROWS_AS(static_cast<void>(str[3]), std::out_of_range);
    CHECK_THROWS_AS(str.assign(2, 'x'), std::out_of_range);
    str.assign(2, '\0');
    str.clear();
    str.clear();
    CHECK_THROWS_AS(str.pop_back(), std::out_of_range);
    CHECK(kinds(s) == std::vector{"call"sv, "visit"sv, "write"sv, "pop"sv});
    CHECK(s.events()[3].data ==
          data{{"block", std::int64_t{0}}, {"index", std::int64_t{0}}, {"count", std::int64_t{2}}});
}

TEST_CASE("typed calls run on the model, and undefined behaviour stops the run") {
    {
        const hv::trace::session s;
        REQUIRE_FALSE(hv::string_examples::run_calls("s.push_back('!'); s[11]; s.reserve(5);"));
        CHECK(kinds(s) == std::vector{"call"sv, "call"sv, "push"sv, "call"sv, "visit"sv, "call"sv});
        CHECK(s.events().front().data == data{{"function", std::string{"string"}},
                                              {"text", std::string{"Hello, heap"}},
                                              {"object_bytes", std::int64_t{32}},
                                              {"local_capacity", std::int64_t{15}}});
    }
    CHECK(hv::string_examples::run_calls("s[12];") ==
          hv::calls::error{.message = "s[12] is past the terminator: s has chars at 0 to 10 and "
                                      "its '\\0' at 11, and [] does not check, so this is "
                                      "undefined behaviour. The run stops.",
                           .where = {.from = 0, .to = 5}});
    CHECK(hv::string_examples::run_calls("s.clear(); s[0] = 'J';") ==
          hv::calls::error{.message = "s[0] = c is past the last char: s is empty, so its '\\0' "
                                      "is at 0, and writing there is undefined behaviour. The "
                                      "run stops.",
                           .where = {.from = 11, .to = 21}});
    CHECK(hv::string_examples::run_calls("s.clear(); s.pop_back();") ==
          hv::calls::error{.message = "s is empty here, and pop_back() on an empty string is "
                                      "undefined behaviour in C++, so the run stops.",
                           .where = {.from = 11, .to = 23}});
}

// The programs the page draws, as in visual.ts, each checked against a snapshot that the visual's
// tests replay. After an intended change to the events, rerun with HV_UPDATE_SNAPSHOTS=1 and
// explain the snapshot diff in the pull request.
TEST_CASE("the page's programs match their snapshots") {
    struct example {
        std::string_view program;
        std::string_view file;
    };
    // The default program fills the local buffer to "Hello, heapview", then one more char moves
    // the string to the heap; after a pop_back, shrink_to_fit brings it back into the object.
    // The second reserves room up front, writes and reads a char and the terminator, then
    // clears and shrinks.
    const auto [program, file] = GENERATE(
        example{"s.push_back('v');\ns.push_back('i');\ns.push_back('e');\ns.push_back('w');\n"
                "s.push_back('!');\ns.pop_back();\ns.shrink_to_fit();",
                "basic.json"},
        example{"s.reserve(20);\ns[0] = 'J';\ns[0];\ns[11];\ns.clear();\ns.shrink_to_fit();",
                "reserve.json"});
    const hv::trace::session s;
    REQUIRE_FALSE(hv::string_examples::run_calls(program));

    const auto snapshot =
        std::filesystem::path{std::source_location::current().file_name()}.parent_path() /
        "snapshots" / file;
    if (std::getenv("HV_UPDATE_SNAPSHOTS") != nullptr) {
        std::ofstream{snapshot} << s.json();
    }
    CHECK(read_file(snapshot) == s.json());
}
