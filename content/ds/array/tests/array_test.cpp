#include "content/ds/array/examples/calls.hpp"
#include "content/ds/array/impl.hpp"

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
#if defined(__x86_64__)
static_assert(sizeof(hv::array<int, 8>) == hv::array_bytes<int, 8>);
static_assert(sizeof(std::array<int, 8>) == hv::array_bytes<int, 8>);
#endif
static_assert(hv::array_bytes<int, 8> == 32);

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

template <std::size_t N> bool same(const hv::array<int, N>& model, const std::array<int, N>& real) {
    return std::ranges::equal(model.elements(), real);
}

} // namespace

TEST_CASE("every call reads and writes what std::array does") {
    std::array<int, 6> real{};
    hv::array<int, 6> model;
    REQUIRE(same(model, real)); // value-initialized: all zeros
    // A fixed walk through every call, index and value: indices 6 and 7 are past the end.
    for (int round = 0; round < 500; ++round) {
        const auto i = static_cast<std::size_t>(round * 7 + 3) % 8;
        const int v = (round * 13) % 101 - 50;
        switch ((round * 5 + round / 3) % 6) {
        case 0:
            if (i < real.size()) {
                real.at(i) = v;
                model.assign(i, v);
            }
            break;
        case 1:
            if (i < real.size()) {
                REQUIRE(model[i] == real.at(i));
            }
            break;
        case 2:
            if (i < real.size()) {
                REQUIRE(model.at(i) == real.at(i));
            } else {
                REQUIRE_THROWS_AS(static_cast<void>(real.at(i)), std::out_of_range);
                REQUIRE_THROWS_AS(static_cast<void>(model.at(i)), std::out_of_range);
            }
            break;
        case 3:
            REQUIRE(model.front() == real.front());
            REQUIRE(model.back() == real.back());
            break;
        default:
            if (round % 10 == 0) {
                real.fill(v);
                model.fill(v);
            }
            break;
        }
        REQUIRE(same(model, real));
    }
    CHECK(model.size() == real.size());
}

TEST_CASE("a subscript writes or reads one cell, and at checks the index first") {
    const hv::trace::session s;
    hv::array<int, 4> a;
    a.assign(2, 7);
    CHECK(a[2] == 7);
    CHECK(a.at(2) == 7);
    CHECK(a.front() == 0);
    CHECK(a.back() == 0);
    CHECK(kinds(s) == std::vector{"call"sv, "write"sv, "visit"sv, "compare"sv, "visit"sv, "visit"sv,
                                  "visit"sv});
    CHECK(s.events()[3].data ==
          data{{"index", std::int64_t{2}}, {"size", std::int64_t{4}}, {"in_range", true}});
    CHECK(s.events()[6].data == data{{"index", std::int64_t{3}}, {"value", std::int64_t{0}}});
}

TEST_CASE("fill writes every cell from first to last, one write each") {
    const hv::trace::session s;
    hv::array<int, 3> a;
    a.fill(5);
    CHECK(a.elements()[0] == 5);
    CHECK(kinds(s) == std::vector{"call"sv, "write"sv, "write"sv, "write"sv});
    CHECK(s.events().back().data == data{{"index", std::int64_t{2}}, {"value", std::int64_t{5}}});
}

TEST_CASE("at past the end records the failed check, then throws; [] past the end is refused") {
    const hv::trace::session s;
    hv::array<int, 4> a;
    CHECK_THROWS_AS(static_cast<void>(a.at(4)), std::out_of_range);
    CHECK(s.events().back().data ==
          data{{"index", std::int64_t{4}}, {"size", std::int64_t{4}}, {"in_range", false}});
    CHECK_THROWS_AS(static_cast<void>(a[4]), std::out_of_range);
    CHECK_THROWS_AS(a.assign(4, 1), std::out_of_range);
    CHECK(s.events().size() == 2);
}

TEST_CASE("typed calls run on the model, and an index past the end stops the run") {
    {
        const hv::trace::session s;
        REQUIRE_FALSE(hv::array_examples::run_calls("a[2] = 7; a[2]; a.fill(1);"));
        CHECK(kinds(s).size() == 1 + 2 + 2 + 1 + 8);
        CHECK(s.events().front().data == data{{"function", std::string{"array"}},
                                              {"size", std::int64_t{8}},
                                              {"element_bytes", std::int64_t{4}},
                                              {"object_bytes", std::int64_t{32}}});
    }
    CHECK(hv::array_examples::run_calls("a[7] = 1; a[8] = 1;") ==
          hv::calls::error{.message = "a[8] is past the end: a has cells 0 to 7, and [] does "
                                      "not check, so this is undefined behaviour. The run stops.",
                           .where = {.from = 10, .to = 18}});
    CHECK(hv::array_examples::run_calls("a.at(8);") ==
          hv::calls::error{.message = "a.at(8) throws std::out_of_range: at checks the index, "
                                      "and a has cells 0 to 7. The run stops.",
                           .where = {.from = 0, .to = 7}});
}

// The programs the page draws, as in visual.ts, each checked against a snapshot that the visual's
// tests replay. After an intended change to the events, rerun with HV_UPDATE_SNAPSHOTS=1 and
// explain the snapshot diff in the pull request.
TEST_CASE("the page's programs match their snapshots") {
    struct example {
        std::string_view program;
        std::string_view file;
    };
    // The default program writes four cells, the last one at index 7, reads one with [] and one
    // with at, then fills the whole array. The second reads both ends and checks an index.
    const auto [program, file] =
        GENERATE(example{"a[0] = 3;\na[1] = 1;\na[2] = 4;\na[7] = 9;\na[2];\na.at(7);\na.fill(5);",
                         "basic.json"},
                 example{"a.fill(1);\na[3] = 8;\na.front();\na.back();\na.at(3);", "ends.json"});
    const hv::trace::session s;
    REQUIRE_FALSE(hv::array_examples::run_calls(program));

    const auto snapshot =
        std::filesystem::path{std::source_location::current().file_name()}.parent_path() /
        "snapshots" / file;
    if (std::getenv("HV_UPDATE_SNAPSHOTS") != nullptr) {
        std::ofstream{snapshot} << s.json();
    }
    CHECK(read_file(snapshot) == s.json());
}
