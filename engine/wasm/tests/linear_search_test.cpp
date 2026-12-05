#include "examples/linear_search.hpp"

#include <hv/trace.hpp>

#include <catch2/catch_test_macros.hpp>

#include <cstdint>
#include <vector>

using hv::examples::linear_search;
using hv::examples::parse_integers;

TEST_CASE("parse_integers accepts commas and whitespace") {
    CHECK(parse_integers("4, 8,15\t16\n") == std::vector<std::int64_t>{4, 8, 15, 16});
    CHECK(parse_integers("-3") == std::vector<std::int64_t>{-3});
    CHECK(parse_integers("") == std::vector<std::int64_t>{});
}

TEST_CASE("parse_integers rejects other text and unsafe integers") {
    CHECK_FALSE(parse_integers("4, x"));
    CHECK_FALSE(parse_integers("4;8"));
    CHECK_FALSE(parse_integers("1.5"));
    CHECK_FALSE(parse_integers("9007199254740992"));
    CHECK(parse_integers("9007199254740991"));
}

TEST_CASE("linear_search compares until it finds the target") {
    const hv::trace::session s;
    const std::vector<std::int64_t> values{4, 8, 15, 16, 23, 42};
    CHECK(linear_search(values, 15) == 2);
    REQUIRE(s.events().size() == 4);
    CHECK(s.events()[2].kind == hv::trace::kind::compare);
    CHECK(s.events()[3].kind == hv::trace::kind::return_);
}

TEST_CASE("linear_search compares every element when the target is missing") {
    const hv::trace::session s;
    const std::vector<std::int64_t> values{4, 8, 15};
    CHECK(linear_search(values, 5) == -1);
    CHECK(s.events().size() == 4);
}
