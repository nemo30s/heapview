#include "content/ds/string-view/examples/calls.hpp"
#include "content/ds/string-view/impl.hpp"
#include "content/ds/string/impl.hpp"

#include <hv/calls.hpp>
#include <hv/trace.hpp>

#include <catch2/catch_test_macros.hpp>
#include <catch2/generators/catch_generators.hpp>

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
static_assert(sizeof(std::string_view) == hv::string_view_bytes);
#endif
static_assert(hv::string_view_bytes == 16);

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

// The same chars in the same order, read through each view.
bool same(const hv::string_view& model, std::string_view real) {
    if (model.size() != real.size()) {
        return false;
    }
    for (std::size_t i = 0; i < real.size(); ++i) {
        if (model[i] != real[i]) {
            return false;
        }
    }
    return true;
}

} // namespace

TEST_CASE("narrowing leaves the chars std::string_view has, and copies none") {
    const std::string text{"Hello, heapview!"};
    const hv::string owner{text};
    // Every pair of cuts from the front and the back of the 16 chars.
    for (std::size_t front = 0; front <= text.size(); ++front) {
        for (std::size_t back = 0; front + back <= text.size(); ++back) {
            std::string_view real{text};
            hv::string_view model{owner};
            real.remove_prefix(front);
            model.remove_prefix(front);
            real.remove_suffix(back);
            model.remove_suffix(back);
            REQUIRE(same(model, real));
            CHECK(model.block() == owner.block_id());
            CHECK(model.start() == front);
        }
    }
}

TEST_CASE("a view is its start and its length; each change is one step") {
    hv::string owner{"Hello, heapview!"};
    const hv::trace::session s;
    hv::string_view view{owner};
    view.remove_prefix(7);
    view.remove_suffix(1);
    CHECK(view[0] == 'h');
    owner.assign(7, 'H');
    CHECK(view[0] == 'H');
    CHECK(kinds(s) == std::vector{"call"sv, "link"sv, "link"sv, "visit"sv, "write"sv, "visit"sv});
    CHECK(s.events()[0].data == data{{"function", std::string{"string_view"}},
                                     {"object_bytes", std::int64_t{16}},
                                     {"block", std::int64_t{1}},
                                     {"index", std::int64_t{0}},
                                     {"size", std::int64_t{16}}});
    CHECK(s.events()[1].data ==
          data{{"block", std::int64_t{1}}, {"index", std::int64_t{7}}, {"size", std::int64_t{9}}});
    CHECK(s.events()[2].data ==
          data{{"block", std::int64_t{1}}, {"index", std::int64_t{7}}, {"size", std::int64_t{8}}});
    CHECK(s.events()[5].data == data{{"block", std::int64_t{1}},
                                     {"index", std::int64_t{7}},
                                     {"value", std::int64_t{'H'}}});
    CHECK_THROWS_AS(static_cast<void>(view[8]), std::out_of_range);
    CHECK_THROWS_AS(view.remove_prefix(9), std::out_of_range);
    CHECK_THROWS_AS(view.remove_suffix(9), std::out_of_range);
    view.remove_suffix(8);
    CHECK(view.size() == 0);
}

TEST_CASE("when the string moves its chars, the view still points at the old block") {
    hv::string owner{"Hello, heapview!"};
    const hv::string_view view{owner};
    owner.push_back('?');
    CHECK(owner.block_id() == 2);
    CHECK(view.block() == 1);
    CHECK(view.size() == 16);
}

TEST_CASE("typed calls run on the string and the view, and undefined behaviour stops the run") {
    {
        const hv::trace::session s;
        REQUIRE_FALSE(hv::string_view_examples::run_calls("sv.remove_prefix(7); s[7] = 'H';"));
        CHECK(kinds(s) ==
              std::vector{"call"sv, "alloc"sv, "call"sv, "call"sv, "link"sv, "call"sv, "write"sv});
        CHECK(s.events()[3].data == data{{"function", std::string{"remove_prefix"}},
                                         {"object", std::string{"sv"}},
                                         {"argument", std::int64_t{7}},
                                         {"statement", std::int64_t{0}},
                                         {"from", std::int64_t{0}},
                                         {"to", std::int64_t{19}}});
        CHECK(s.events()[5].data.at(1).second == hv::trace::value{std::string{"s"}});
    }
    CHECK(hv::string_view_examples::run_calls("s.push_back('?'); sv[0];") ==
          hv::calls::error{.message = "sv still points into block 1, which s freed when it moved "
                                      "its chars to block 2. sv dangles: reading through it is "
                                      "undefined behaviour, so the run stops.",
                           .where = {.from = 18, .to = 23}});
    CHECK(hv::string_view_examples::run_calls("sv.remove_suffix(1); sv[15];") ==
          hv::calls::error{.message = "sv[15] is past the end: sv has 15 chars, sv[0] to sv[14]. "
                                      "A view has no '\\0' after its last char, and [] does not "
                                      "check, so this is undefined behaviour. The run stops.",
                           .where = {.from = 21, .to = 27}});
    CHECK(hv::string_view_examples::run_calls("sv.remove_prefix(17);") ==
          hv::calls::error{.message = "remove_prefix(17) removes more chars than sv has: sv has "
                                      "16 chars, sv[0] to sv[15]. Removing more than the size is "
                                      "undefined behaviour, so the run stops.",
                           .where = {.from = 0, .to = 20}});
    CHECK(hv::string_view_examples::run_calls("s[16] = 'x';") ==
          hv::calls::error{.message = "s[16] = c is past the last char: s has chars at 0 to 15 "
                                      "and its '\\0' at 16, and writing there is undefined "
                                      "behaviour. The run stops.",
                           .where = {.from = 0, .to = 11}});
    CHECK(
        hv::string_view_examples::run_calls("sv[0] = 'x';").value_or(hv::calls::error{}).message ==
        "sv[i] can be read here but not assigned: sv[0];");
}

// The programs the page draws, as in visual.ts, each checked against a snapshot that the visual's
// tests replay. After an intended change to the events, rerun with HV_UPDATE_SNAPSHOTS=1 and
// explain the snapshot diff in the pull request.
TEST_CASE("the page's programs match their snapshots") {
    struct example {
        std::string_view program;
        std::string_view file;
    };
    // The default program narrows sv to "heapview", reads through it, writes through s and reads
    // the change through sv; then one more char moves s to a new block, freeing the one sv
    // points at.
    const auto [program, file] = GENERATE(example{"sv.remove_prefix(7);\nsv.remove_suffix(1);\nsv["
                                                  "0];\ns[7] = 'H';\nsv[0];\ns.push_back('?');",
                                                  "basic.json"});
    const hv::trace::session s;
    REQUIRE_FALSE(hv::string_view_examples::run_calls(program));

    const auto snapshot =
        std::filesystem::path{std::source_location::current().file_name()}.parent_path() /
        "snapshots" / file;
    if (std::getenv("HV_UPDATE_SNAPSHOTS") != nullptr) {
        std::ofstream{snapshot} << s.json();
    }
    CHECK(read_file(snapshot) == s.json());
}
