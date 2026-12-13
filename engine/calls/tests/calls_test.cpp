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

constexpr std::array chars{
    method{.name = "push_back",
           .argument = "a char",
           .min = 0,
           .max = 126,
           .sample = 'a',
           .argument_is = hv::calls::literal::character},
    method{.name = hv::calls::subscript,
           .argument = "an index",
           .min = 0,
           .max = 9,
           .sample = 0,
           .value = "a char",
           .value_min = ' ',
           .value_max = '~',
           .value_sample = 'J',
           .value_is = hv::calls::literal::character},
};

// The error a program gives: its message and the text it underlines.
std::pair<std::string, std::string> error_of(std::string_view text,
                                             std::span<const method> table = methods) {
    const std::string_view name = table.front().name;
    const auto parsed =
        hv::calls::parse(text, name == "insert" || name == "push_back" ? "s" : "a", table);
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

TEST_CASE("a char in single quotes is its code, and so is each escape") {
    const auto parsed = hv::calls::parse(
        R"(s.push_back('h'); s.push_back( ' ' );s.push_back('\0');s.push_back('\'');)"
        R"(s.push_back('\\'); s.push_back('/'); // a slash
s[0] = '~';)",
        "s", chars);
    REQUIRE(parsed);
    REQUIRE(parsed->size() == 7);
    CHECK((*parsed)[0].argument == 'h');
    CHECK((*parsed)[0].argument_is == hv::calls::literal::character);
    CHECK((*parsed)[0].where == span{.from = 0, .to = 16});
    CHECK((*parsed)[1].argument == ' ');
    CHECK((*parsed)[2].argument == 0);
    CHECK((*parsed)[3].argument == '\'');
    CHECK((*parsed)[4].argument == '\\');
    CHECK((*parsed)[5].argument == '/');
    CHECK((*parsed)[6].argument == 0);
    CHECK((*parsed)[6].argument_is == hv::calls::literal::number);
    CHECK((*parsed)[6].value == '~');
    CHECK((*parsed)[6].value_is == hv::calls::literal::character);
}

TEST_CASE("each char mistake gets a message that says what to write, and underlines where") {
    using result = std::pair<std::string, std::string>;
    const std::string broken =
        R"(A char is one character in single quotes, such as 'a', or '\0' for the null char.)";
    CHECK(error_of("s.push_back(104);", chars) ==
          result{"Write the char in single quotes, as in s.push_back('a');", "104"});
    CHECK(error_of("s.push_back('ab');", chars) == result{broken, "'"});
    CHECK(error_of("s.push_back('');", chars) == result{broken, "'"});
    CHECK(error_of(R"(s.push_back('\n');)", chars) == result{broken, "'"});
    CHECK(error_of("s.push_back('a", chars) == result{broken, "'"});
    CHECK(error_of("s.push_back(x);", chars) ==
          result{"Expected a char or ) here, as in s.push_back('a');", "x"});
    CHECK(error_of("s.push_back();", chars) ==
          result{"push_back needs a char, as in s.push_back('a');", "()"});
    CHECK(error_of("s.push_back('a' 'b');", chars) == result{"Expected ) after the char.", "'"});
    CHECK(error_of("s[0] = 74;", chars) ==
          result{"Write the char in single quotes, as in s[0] = 'J';", "74"});
    CHECK(error_of("s[0] = ;", chars) == result{"Expected a char after =, as in s[0] = 'J';", ";"});
    CHECK(error_of(R"(s[0] = '\0';)", chars) ==
          result{"s[i] can be assigned a char from ' ' to '~'.", R"('\0')"});
    CHECK(error_of("s.insert('a');") ==
          result{"Expected a number or ) here, as in s.insert(17);", "'"});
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

TEST_CASE("announcing a call records a char as written") {
    const hv::trace::session s;
    const auto parsed = hv::calls::parse(R"(s.push_back('\''); s[1] = 'x';)", "s", chars);
    REQUIRE(parsed);
    hv::calls::announce("s", (*parsed)[0], 0);
    hv::calls::announce("s", (*parsed)[1], 1);
    using data = std::vector<std::pair<std::string, hv::trace::value>>;
    REQUIRE(s.events().size() == 2);
    CHECK(s.events()[0].data == data{{"function", std::string{"push_back"}},
                                     {"object", std::string{"s"}},
                                     {"argument", std::string{R"('\'')"}},
                                     {"statement", std::int64_t{0}},
                                     {"from", std::int64_t{0}},
                                     {"to", std::int64_t{17}}});
    CHECK(s.events()[1].data == data{{"function", std::string{"operator[]"}},
                                     {"object", std::string{"s"}},
                                     {"argument", std::int64_t{1}},
                                     {"value", std::string{"'x'"}},
                                     {"statement", std::int64_t{1}},
                                     {"from", std::int64_t{19}},
                                     {"to", std::int64_t{29}}});
}

TEST_CASE("an error becomes the JSON the C interface returns, quotes escaped") {
    CHECK(hv::calls::to_json({.message = R"(a "b" \ c)", .where = {.from = 2, .to = 5}}) ==
          R"({"error":{"message":"a \"b\" \\ c","from":2,"to":5}})");
}

TEST_CASE("a program may call several objects, each with its own calls") {
    const std::array objects{hv::calls::object{.name = "s", .methods = chars},
                             hv::calls::object{.name = "sv", .methods = read_only}};
    const auto parsed = hv::calls::parse("s.push_back('h');\nsv[2];\ns[0] = 'J';", objects);
    REQUIRE(parsed);
    REQUIRE(parsed->size() == 3);
    CHECK((*parsed)[0].object == "s");
    CHECK((*parsed)[1].object == "sv");
    CHECK((*parsed)[1].argument == 2);
    CHECK((*parsed)[2].object == "s");
    CHECK((*parsed)[2].value == 'J');
    CHECK(hv::calls::parse("s.insert(1);", "s", methods)->front().object == "s");

    // The error a program on both objects gives: its message and the text it underlines.
    const auto error_on = [&](std::string_view text) {
        const auto bad = hv::calls::parse(text, objects);
        REQUIRE_FALSE(bad);
        const span where = bad.error().where;
        return std::pair<std::string, std::string>{
            bad.error().message, std::string{text.substr(where.from, where.to - where.from)}};
    };
    CHECK(error_on("t[0];") == std::pair<std::string, std::string>{
                                   "There is no t here: the objects are s and sv.", "t"});
    CHECK(error_on("# sv[0];").first == "Start each call with s or sv, as in s.push_back('a');");
    CHECK(error_on("sv.push_back('a');").first ==
          "sv.push_back is not a call this model has. It has sv[i].");
    CHECK(error_on("sv[0] = 'x';").first == "sv[i] can be read here but not assigned: sv[2];");
}
