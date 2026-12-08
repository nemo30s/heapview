#include <hv/calls.hpp>
#include <hv/trace.hpp>

#include <catch2/catch_test_macros.hpp>

#include <array>
#include <cstddef>
#include <cstdint>
#include <optional>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

namespace {

using hv::calls::method;
using hv::calls::span;

constexpr std::array methods{
    method{.name = "insert", .argument = "a key", .min = -100, .max = 100, .sample = 17},
    method{.name = "clear"},
};

// The error a program gives: its message and the text it underlines.
std::pair<std::string, std::string> error_of(std::string_view text) {
    const auto parsed = hv::calls::parse(text, "s", methods);
    REQUIRE_FALSE(parsed);
    const span where = parsed.error().where;
    return {parsed.error().message, std::string{text.substr(where.from, where.to - where.from)}};
}

} // namespace

TEST_CASE("calls parse with any spacing and comments, and an empty program holds none") {
    const auto parsed = hv::calls::parse(
        "  s.insert(17);\n// grow it\ns . insert ( -3 ) ;s.clear();s.insert(+4);", "s", methods);
    REQUIRE(parsed);
    REQUIRE(parsed->size() == 4);
    CHECK((*parsed)[0].name == "insert");
    CHECK((*parsed)[0].argument == 17);
    CHECK((*parsed)[0].where == span{.from = 2, .to = 14});
    CHECK((*parsed)[1].argument == -3);
    CHECK((*parsed)[2].name == "clear");
    CHECK_FALSE((*parsed)[2].argument);
    CHECK((*parsed)[3].argument == 4);
    CHECK(hv::calls::parse("", "s", methods)->empty());
    CHECK(hv::calls::parse(" // nothing yet\n", "s", methods)->empty());
}

TEST_CASE("each mistake gets a message that says what to write, and underlines where") {
    CHECK(error_of("t.insert(1);") == std::pair<std::string, std::string>{
                                          "There is no t here: the container is called s.", "t"});
    CHECK(error_of("s.push(1);").first ==
          "s.push is not a call this model has. It has insert, clear.");
    CHECK(error_of("s.push(1);").second == "push");
    CHECK(error_of("s.insert();").first == "insert needs a key, as in s.insert(17);");
    CHECK(error_of("s.insert();").second == "()");
    CHECK(error_of("s.clear(3);") ==
          std::pair<std::string, std::string>{"clear takes nothing: s.clear();", "3"});
    CHECK(error_of("s.insert(101);") ==
          std::pair<std::string, std::string>{"insert takes a key from -100 to 100.", "101"});
    CHECK(error_of("s.insert(99999999999999999999);").second == "99999999999999999999");
    CHECK(error_of("s.insert(1)") ==
          std::pair<std::string, std::string>{"Expected ; to end the call.", ""});
    CHECK(error_of("s.insert(1) s.clear();").second == "s");
    CHECK(error_of("s.insert(x);").first == "Expected a number or ) here, as in s.insert(17);");
    CHECK(error_of("s.insert(1 2);").first == "Expected ) after the number.");
    CHECK(error_of("s insert(1);").first == "Expected a . after s, as in s.insert(17);");
    CHECK(error_of("s.insert 1;").first == "Expected ( after s.insert, as in s.insert(17);");
    CHECK(error_of("s.;").first == "Expected the name of a call after s.");
    CHECK(error_of("# s.insert(1);") ==
          std::pair<std::string, std::string>{"Start each call with s, as in s.insert(17);", "#"});
}

TEST_CASE("a program holds at most max_calls calls") {
    std::string program;
    for (std::size_t i = 0; i < hv::calls::max_calls; ++i) {
        program += "s.clear();";
    }
    CHECK(hv::calls::parse(program, "s", methods));
    program += " s.clear();";
    CHECK(error_of(program).first == "Up to 100 calls can run at a time.");
}

TEST_CASE("announcing a call records its function, argument and text") {
    const hv::trace::session s;
    const auto parsed = hv::calls::parse("s.insert(5); s.clear();", "s", methods);
    REQUIRE(parsed);
    hv::calls::announce("s", (*parsed)[0], 0);
    hv::calls::announce("s", (*parsed)[1], 1);
    using data = std::vector<std::pair<std::string, hv::trace::value>>;
    REQUIRE(s.events().size() == 2);
    CHECK(s.events()[0].kind == hv::trace::kind::call);
    CHECK(s.events()[0].data == data{{"function", std::string{"insert"}},
                                     {"object", std::string{"s"}},
                                     {"argument", std::int64_t{5}},
                                     {"statement", std::int64_t{0}},
                                     {"from", std::int64_t{0}},
                                     {"to", std::int64_t{11}}});
    CHECK(s.events()[1].data == data{{"function", std::string{"clear"}},
                                     {"object", std::string{"s"}},
                                     {"statement", std::int64_t{1}},
                                     {"from", std::int64_t{13}},
                                     {"to", std::int64_t{22}}});
}

TEST_CASE("an error becomes the JSON the C interface returns, quotes escaped") {
    CHECK(hv::calls::to_json({.message = R"(a "b" \ c)", .where = {.from = 2, .to = 5}}) ==
          R"({"error":{"message":"a \"b\" \\ c","from":2,"to":5}})");
}
