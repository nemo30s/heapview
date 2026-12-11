#include <hv/calls.hpp>
#include <hv/trace.hpp>

#include <catch2/catch_test_macros.hpp>

#include <array>
#include <cstddef>
#include <cstdint>
#include <optional>
#include <span>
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

constexpr std::array indexed{
    method{.name = hv::calls::subscript,
           .argument = "an index",
           .min = 0,
           .max = 7,
           .sample = 2,
           .value = "a value",
           .value_min = -100,
           .value_max = 100,
           .value_sample = 7},
    method{.name = "fill", .argument = "a value", .min = -100, .max = 100, .sample = 0},
};

constexpr std::array read_only{
    method{.name = hv::calls::subscript, .argument = "an index", .min = 0, .max = 7, .sample = 2},
};

// The error a program gives: its message and the text it underlines.
std::pair<std::string, std::string> error_of(std::string_view text,
                                             std::span<const method> table = methods) {
    const auto parsed = hv::calls::parse(text, table.front().name == "insert" ? "s" : "a", table);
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

TEST_CASE("a subscript reads an element, or assigns it when followed by = and a value") {
    const auto parsed = hv::calls::parse("a[2] = 7;\na [ +3 ] ;a[0]=-5; a.fill(1);", "a", indexed);
    REQUIRE(parsed);
    REQUIRE(parsed->size() == 4);
    CHECK((*parsed)[0].name == hv::calls::subscript);
    CHECK((*parsed)[0].argument == 2);
    CHECK((*parsed)[0].value == 7);
    CHECK((*parsed)[0].where == span{.from = 0, .to = 8});
    CHECK((*parsed)[1].argument == 3);
    CHECK_FALSE((*parsed)[1].value);
    CHECK((*parsed)[1].where == span{.from = 10, .to = 18});
    CHECK((*parsed)[2].value == -5);
    CHECK((*parsed)[3].name == "fill");
    CHECK_FALSE((*parsed)[3].value);
}

TEST_CASE("each subscript mistake gets a message that says what to write, and underlines where") {
    using result = std::pair<std::string, std::string>;
    CHECK(error_of("s[1];") == result{"s has no [ ] here. It has insert, clear.", "["});
    CHECK(error_of("a[] = 7;", indexed) == result{"Expected an index here, as in a[2] = 7;", "]"});
    CHECK(error_of("a[8];", indexed) == result{"a[i] takes an index from 0 to 7.", "8"});
    CHECK(error_of("a[-1];", indexed) == result{"a[i] takes an index from 0 to 7.", "-1"});
    CHECK(error_of("a[2;", indexed) == result{"Expected ] after the index.", ";"});
    CHECK(error_of("a[2] = ;", indexed) ==
          result{"Expected a number after =, as in a[2] = 7;", ";"});
    CHECK(error_of("a[2] = 101;", indexed) ==
          result{"a[i] can be assigned a value from -100 to 100.", "101"});
    CHECK(error_of("a[2] = 7", indexed) == result{"Expected ; to end the call.", ""});
    CHECK(error_of("a[2] = 7;", read_only) ==
          result{"a[i] can be read here but not assigned: a[2];", "="});
    CHECK(error_of("a.push(1);", indexed).first ==
          "a.push is not a call this model has. It has a[i], fill.");
    CHECK(error_of("a fill(1);", indexed).first == "Expected . or [ after a, as in a[2] = 7;");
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

TEST_CASE("announcing a subscript records its index as the argument, and what it assigns") {
    const hv::trace::session s;
    const auto parsed = hv::calls::parse("a[2] = 7; a[2];", "a", indexed);
    REQUIRE(parsed);
    hv::calls::announce("a", (*parsed)[0], 0);
    hv::calls::announce("a", (*parsed)[1], 1);
    using data = std::vector<std::pair<std::string, hv::trace::value>>;
    REQUIRE(s.events().size() == 2);
    CHECK(s.events()[0].data == data{{"function", std::string{"operator[]"}},
                                     {"object", std::string{"a"}},
                                     {"argument", std::int64_t{2}},
                                     {"value", std::int64_t{7}},
                                     {"statement", std::int64_t{0}},
                                     {"from", std::int64_t{0}},
                                     {"to", std::int64_t{8}}});
    CHECK(s.events()[1].data == data{{"function", std::string{"operator[]"}},
                                     {"object", std::string{"a"}},
                                     {"argument", std::int64_t{2}},
                                     {"statement", std::int64_t{1}},
                                     {"from", std::int64_t{10}},
                                     {"to", std::int64_t{14}}});
    CHECK(s.events()[0].line == s.events()[1].line);
}

TEST_CASE("an error becomes the JSON the C interface returns, quotes escaped") {
    CHECK(hv::calls::to_json({.message = R"(a "b" \ c)", .where = {.from = 2, .to = 5}}) ==
          R"({"error":{"message":"a \"b\" \\ c","from":2,"to":5}})");
}
