#include "content/ds/ring-buffer/examples/calls.hpp"
#include "content/ds/ring-buffer/impl.hpp"

#include <hv/trace.hpp>

#include <catch2/catch_test_macros.hpp>
#include <catch2/generators/catch_generators.hpp>

#include <array>
#include <cstddef>
#include <cstdint>
#include <cstdlib>
#include <deque>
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

// The model's sizes are those of the reference platform; check them where this is it.
#if defined(__x86_64__)
static_assert(sizeof(hv::ring_buffer<int, 8>) == hv::ring_buffer_bytes<int, 8>);
static_assert(sizeof(std::size_t) == hv::reference_size<std::size_t>);
#endif
static_assert(hv::ring_buffer_bytes<int, 8> == 48);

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

// The `index` of every event of kind `k`, in order.
std::vector<std::int64_t> indices(const hv::trace::session& s, hv::trace::kind k) {
    std::vector<std::int64_t> out;
    for (const auto& e : s.events()) {
        if (e.kind == k) {
            out.push_back(std::get<std::int64_t>(e.data.front().second));
        }
    }
    return out;
}

} // namespace

TEST_CASE("pushes and pops come back in first-in, first-out order, as from a std::deque") {
    std::deque<int> real;
    hv::ring_buffer<int, 5> model;
    // Bursts of pushes and pops of different lengths, so both indices wrap many times.
    int next = 0;
    for (int round = 0; round < 60; ++round) {
        for (int k = 0; k < round % 4 + 1 && !model.full(); ++k) {
            real.push_back(next);
            model.push(next++);
        }
        for (int k = 0; k < round % 3 + 1 && !model.empty(); ++k) {
            REQUIRE(model.pop() == real.front());
            real.pop_front();
        }
        REQUIRE(model.size() == real.size());
        REQUIRE(model.elements() == std::vector(real.begin(), real.end()));
    }
    CHECK(next > 100);
}

TEST_CASE("a push writes after the newest element and wraps from the last cell to cell 0") {
    const hv::trace::session s;
    hv::ring_buffer<int, 4> q;
    for (int v : {1, 2, 3}) {
        q.push(v);
    }
    q.pop();
    q.pop();
    q.push(4);
    q.push(5); // the tail passes cell 3 and comes back to 0
    q.push(6);
    CHECK(q.head() == 2);
    CHECK(q.elements() == std::vector{3, 4, 5, 6});
    CHECK(q.full());
    CHECK(indices(s, hv::trace::kind::write) == std::vector<std::int64_t>{0, 1, 2, 3, 0, 1});
    CHECK(kinds(s) == std::vector{"call"sv, "write"sv, "write"sv, "write"sv, "pop"sv, "pop"sv,
                                  "write"sv, "write"sv, "write"sv});
}

TEST_CASE("a pop reads at the head and moves it on, wrapping it to cell 0 too") {
    const hv::trace::session s;
    hv::ring_buffer<int, 3> q;
    q.push(1);
    q.push(2);
    q.push(3);
    CHECK(q.pop() == 1);
    q.push(4);
    CHECK(q.pop() == 2);
    CHECK(q.pop() == 3);
    CHECK(q.head() == 0); // past the last cell, back to the first
    CHECK(q.pop() == 4);
    CHECK(q.empty());
    CHECK(indices(s, hv::trace::kind::pop) == std::vector<std::int64_t>{0, 1, 2, 0});
    const auto& last = s.events().back();
    CHECK(last.data == std::vector<std::pair<std::string, hv::trace::value>>{
                           {"index", std::int64_t{0}}, {"value", std::int64_t{4}}});
}

TEST_CASE("the model refuses a push when full and a pop when empty") {
    hv::ring_buffer<int, 2> q;
    CHECK_THROWS_AS(q.pop(), std::out_of_range);
    q.push(1);
    q.push(2);
    CHECK_THROWS_AS(q.push(3), std::length_error);
    CHECK(q.elements() == std::vector{1, 2});
}

TEST_CASE("typed calls run on the model, and a full push or an empty pop stops the run") {
    {
        const hv::trace::session s;
        REQUIRE_FALSE(hv::ring_buffer_examples::run_calls("q.push(1); q.pop();"));
        CHECK(kinds(s) == std::vector{"call"sv,            // ring_buffer()
                                      "call"sv, "write"sv, // push(1)
                                      "call"sv, "pop"sv}); // pop()
        CHECK(s.events().front().data == std::vector<std::pair<std::string, hv::trace::value>>{
                                             {"function", std::string{"ring_buffer"}},
                                             {"capacity", std::int64_t{8}},
                                             {"element_bytes", std::int64_t{4}},
                                             {"object_bytes", std::int64_t{48}}});
    }
    CHECK(hv::ring_buffer_examples::run_calls("q.push(1); q.pop(); q.pop();") ==
          hv::calls::error{
              .message = "q is empty here, and pop() has nothing to remove, so the run stops.",
              .where = {.from = 20, .to = 27}});
    std::string full;
    for (int i = 0; i < 9; ++i) {
        full += "q.push(" + std::to_string(i) + ");";
    }
    CHECK(hv::ring_buffer_examples::run_calls(full) ==
          hv::calls::error{.message = "q is full here: all 8 cells hold elements, and a push "
                                      "would overwrite the oldest one, so the run stops.",
                           .where = {.from = 80, .to = 89}});
}

// The programs the page draws, as in visual.ts, each checked against a snapshot that the visual's
// tests replay. After an intended change to the events, rerun with HV_UPDATE_SNAPSHOTS=1 and
// explain the snapshot diff in the pull request.
TEST_CASE("the page's programs match their snapshots") {
    struct example {
        std::string_view program;
        std::string_view file;
    };
    // The default program frees two cells at the front, then fills past the last cell, so the
    // tail wraps to cell 0. The second fills all eight cells, pops one, and reuses its cell.
    const auto [program, file] =
        GENERATE(example{"q.push(3);\nq.push(1);\nq.push(4);\nq.push(1);\nq.push(5);\nq.push(9);\n"
                         "q.pop();\nq.pop();\nq.push(2);\nq.push(6);\nq.push(5);",
                         "basic.json"},
                 example{"q.push(1);\nq.push(2);\nq.push(3);\nq.push(4);\nq.push(5);\nq.push(6);\n"
                         "q.push(7);\nq.push(8);\nq.pop();\nq.push(9);",
                         "full.json"});
    const hv::trace::session s;
    REQUIRE_FALSE(hv::ring_buffer_examples::run_calls(program));

    const auto snapshot =
        std::filesystem::path{std::source_location::current().file_name()}.parent_path() /
        "snapshots" / file;
    if (std::getenv("HV_UPDATE_SNAPSHOTS") != nullptr) {
        std::ofstream{snapshot} << s.json();
    }
    CHECK(read_file(snapshot) == s.json());
}
