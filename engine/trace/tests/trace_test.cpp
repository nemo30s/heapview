#include "hv/trace.hpp"

#include <catch2/catch_test_macros.hpp>
#include <catch2/matchers/catch_matchers_string.hpp>

#include <cstdint>
#include <cstdlib>
#include <filesystem>
#include <fstream>
#include <source_location>
#include <sstream>
#include <stdexcept>
#include <string>

namespace hv::trace::testing {
void scenario();
} // namespace hv::trace::testing

namespace {

using hv::trace::emit;
using hv::trace::kind;
using hv::trace::session;

std::string read_file(const std::filesystem::path& path) {
    const std::ifstream in{path};
    std::stringstream text;
    text << in.rdbuf();
    return text.str();
}

} // namespace

TEST_CASE("emit without a session records nothing and does not fail") {
    REQUIRE_NOTHROW(emit(kind::visit, {{"node", 1}}));
}

TEST_CASE("a session records kind, location and data in order") {
    const session s;
    const auto line = std::source_location::current().line() + 1;
    emit(kind::compare, {{"lhs", 55}, {"rhs", 42}, {"equal", false}});
    emit(kind::return_, {});

    REQUIRE(s.events().size() == 2);
    const auto& e = s.events()[0];
    CHECK(e.kind == kind::compare);
    // Repository-relative thanks to -ffile-prefix-map, so the site can link it on GitHub.
    CHECK(e.file == "engine/trace/tests/trace_test.cpp");
    CHECK(e.line == line);
    REQUIRE(e.data.size() == 3);
    CHECK(e.data[0].first == "lhs");
    CHECK(std::get<std::int64_t>(e.data[0].second) == 55);
    CHECK_FALSE(std::get<bool>(e.data[2].second));
    CHECK(hv::trace::name(s.events()[1].kind) == "return");
}

TEST_CASE("sessions nest and the outer one resumes") {
    const session outer;
    emit(kind::push, {});
    {
        const session inner;
        emit(kind::pop, {});
        CHECK(inner.events().size() == 1);
    }
    emit(kind::push, {});
    CHECK(outer.events().size() == 2);
}

TEST_CASE("emit rejects what the schema rejects") {
    const session s;
    CHECK_THROWS_AS(emit(kind::alloc, {{"Bytes", 8}}), std::invalid_argument);
    CHECK_THROWS_AS(emit(kind::alloc, {{"", 8}}), std::invalid_argument);

    constexpr std::int64_t limit = 9'007'199'254'740'991; // 2^53 - 1
    CHECK_NOTHROW(emit(kind::hash, {{"hash", limit}}));
    CHECK_THROWS_AS(emit(kind::hash, {{"hash", limit + 1}}), std::out_of_range);
    CHECK_THROWS_AS(emit(kind::hash, {{"hash", -limit - 1}}), std::out_of_range);
    CHECK(s.events().size() == 1);
}

TEST_CASE("a session stops recording at its limit and says so") {
    const session s{2};
    for (std::int64_t i = 0; i < 3; ++i) {
        emit(kind::visit, {{"node", i}});
    }
    CHECK(s.events().size() == 2);
    CHECK(s.truncated());
    CHECK_THAT(s.json(), Catch::Matchers::StartsWith(R"({"version":1,"truncated":true,)"));
}

TEST_CASE("json escapes quotes, backslashes and control characters") {
    const session s;
    emit(kind::write, {{"text", std::string{"a\"b\\c\n\x01"}}});
    CHECK_THAT(s.json(), Catch::Matchers::ContainsSubstring(R"("text":"a\"b\\c\n\u0001")"));
}

TEST_CASE("the scenario trace matches its snapshot") {
    const session s;
    hv::trace::testing::scenario();

    const auto snapshot =
        std::filesystem::path{std::source_location::current().file_name()}.parent_path() /
        "snapshots" / "scenario.json";
    // After an intended change to the output, rerun with HV_UPDATE_SNAPSHOTS=1 and explain the
    // snapshot diff in the pull request.
    if (std::getenv("HV_UPDATE_SNAPSHOTS") != nullptr) {
        std::ofstream{snapshot} << s.json();
    }
    CHECK(read_file(snapshot) == s.json());
}
