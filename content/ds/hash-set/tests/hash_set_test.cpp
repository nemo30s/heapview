#include "content/ds/hash-set/examples/calls.hpp"
#include "content/ds/hash-set/impl.hpp"

#include <hv/trace.hpp>

#include <catch2/catch_test_macros.hpp>
#include <catch2/generators/catch_generators.hpp>

#include <array>
#include <cstddef>
#include <cstdint>
#include <cstdlib>
#include <filesystem>
#include <fstream>
#include <optional>
#include <source_location>
#include <sstream>
#include <string>
#include <string_view>
#include <unordered_set>
#include <utility>
#include <vector>

namespace {

// The model's sizes are those of the reference platform; check them where this is it.
#if defined(__GLIBCXX__) && defined(__x86_64__)
static_assert(sizeof(std::unordered_set<int>) == hv::unordered_set_header_bytes);
static_assert(sizeof(std::__detail::_Hash_node<int, false>) == hv::unordered_set_node_bytes<int>);
static_assert(sizeof(std::__detail::_Hash_node_base*) == hv::pointer_bytes);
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

// Checks what a reader can observe of the table: size, bucket count, iteration order, buckets.
void require_same(const hv::unordered_set<int>& model, const std::unordered_set<int>& real) {
    REQUIRE(model.size() == real.size());
    REQUIRE(model.bucket_count() == real.bucket_count());
    REQUIRE(model.elements() == std::vector<int>(real.begin(), real.end()));
    for (const int key : real) {
        REQUIRE(model.bucket(key) == real.bucket(key));
    }
}

// Keys spread over [-spread, spread] by a multiplicative hash of their position: negative keys
// and repeats included, and the same keys on every platform.
std::vector<int> mixed_keys(std::size_t n, int spread) {
    const std::uint64_t range = (static_cast<std::uint64_t>(spread) * 2) + 1;
    std::vector<int> keys;
    keys.reserve(n);
    for (std::uint64_t i = 0; i < n; ++i) {
        keys.push_back(static_cast<int>((i * 2654435761U) % range) - spread);
    }
    return keys;
}

} // namespace

TEST_CASE("inserting keys grows the table and orders it exactly as std::unordered_set does") {
#if !defined(__GLIBCXX__)
    SKIP("hv::unordered_set models libstdc++; this build uses another standard library");
#endif
    std::unordered_set<int> real;
    hv::unordered_set<int> model;
    require_same(model, real);
    for (const int key : mixed_keys(3000, 2000)) {
        REQUIRE(model.insert(key) == real.insert(key).second);
        require_same(model, real);
    }
}

TEST_CASE("a bucket hint picks the same bucket count, and growth continues from there") {
#if !defined(__GLIBCXX__)
    SKIP("hv::unordered_set models libstdc++; this build uses another standard library");
#endif
    for (std::size_t hint = 0; hint <= 40; ++hint) {
        CAPTURE(hint);
        std::unordered_set<int> real(hint);
        hv::unordered_set<int> model(hint);
        require_same(model, real);
        for (const int key : mixed_keys(120, 60)) {
            model.insert(key);
            real.insert(key);
            require_same(model, real);
        }
    }
}

TEST_CASE("rehash and reserve pick the same bucket counts as std::unordered_set") {
#if !defined(__GLIBCXX__)
    SKIP("hv::unordered_set models libstdc++; this build uses another standard library");
#endif
    std::unordered_set<int> real;
    hv::unordered_set<int> model;
    const auto keys = mixed_keys(200, 500);
    std::size_t next = 0;
    // Grow, shrink below the size, ask for the current count, then insert and repeat.
    for (const std::size_t request :
         std::to_array<std::size_t>({0, 1, 7, 13, 100, 3, 29, 30, 500, 2, 1000, 64})) {
        CAPTURE(request);
        model.rehash(request);
        real.rehash(request);
        require_same(model, real);
        model.reserve(request);
        real.reserve(request);
        require_same(model, real);
        for (std::size_t i = 0; i < 15; ++i, ++next) {
            model.insert(keys[next]);
            real.insert(keys[next]);
            require_same(model, real);
        }
    }
}

TEST_CASE("erase, find, count and contains agree with std::unordered_set at every step") {
#if !defined(__GLIBCXX__)
    SKIP("hv::unordered_set models libstdc++; this build uses another standard library");
#endif
    std::unordered_set<int> real;
    hv::unordered_set<int> model;
    const auto keys = mixed_keys(4000, 300);
    for (std::size_t i = 0; i < keys.size(); ++i) {
        const int key = keys[i];
        CAPTURE(i, key);
        if (i % 4 < 2) {
            REQUIRE(model.insert(key) == real.insert(key).second);
        } else if (i % 4 == 2) {
            REQUIRE(model.erase(key) == real.erase(key));
        } else {
            const auto found = real.find(key);
            REQUIRE(model.find(key) ==
                    (found == real.end() ? std::nullopt : std::optional{*found}));
            REQUIRE(model.count(key) == real.count(key));
            REQUIRE(model.contains(key) == real.contains(key));
        }
        require_same(model, real);
    }
    // Emptying it in iteration order erases every bucket's first node in turn.
    for (const int key : std::vector(real.begin(), real.end())) {
        REQUIRE(model.erase(key) == real.erase(key));
        require_same(model, real);
    }
    REQUIRE(model.size() == 0);
    for (const int key : keys) {
        model.insert(key);
        real.insert(key);
    }
    require_same(model, real);
}

TEST_CASE("an insert hashes, compares along its bucket, allocates, then links") {
    const hv::trace::session s;
    hv::unordered_set<int> set(5);
    CHECK(set.insert(42));
    CHECK(set.insert(7)); // 42 % 5 == 7 % 5 == 2
    CHECK_FALSE(set.insert(42));
    using namespace std::string_view_literals;
    CHECK(kinds(s) == std::vector{
                          "call"sv,
                          "alloc"sv, // 5 buckets
                          "hash"sv,
                          "alloc"sv, // node 42
                          "link"sv,
                          "hash"sv,
                          "compare"sv, // 7 == 42?
                          "alloc"sv,
                          "link"sv,
                          "hash"sv,
                          "compare"sv, // 42 == 7?
                          "compare"sv, // 42 == 42: no insert
                      });
    using data = std::vector<std::pair<std::string, hv::trace::value>>;
    CHECK(s.events()[5].data == data{{"key", std::int64_t{7}},
                                     {"hash", std::string{"7"}},
                                     {"bucket", std::int64_t{2}},
                                     {"buckets", std::int64_t{5}},
                                     {"function", std::string{"insert"}}});
    // 7 joins bucket 2 at its front, after the node before bucket 2: _M_before_begin.
    CHECK(s.events()[8].data == data{{"block", std::int64_t{3}},
                                     {"bucket", std::int64_t{2}},
                                     {"after", std::int64_t{0}}});
    CHECK(s.events()[11].data ==
          data{{"lhs", std::int64_t{42}}, {"rhs", std::int64_t{42}}, {"equal", true}});
}

TEST_CASE("an erase hashes, compares along its bucket, unlinks, then frees the node") {
    const hv::trace::session s;
    hv::unordered_set<int> set(5);
    set.insert(42);
    set.insert(7);
    set.insert(3); // the list is 3, 7, 42; bucket 2 starts after 3
    const auto before = s.events().size();
    CHECK(set.erase(42) == 1);
    CHECK(set.erase(9) == 0); // bucket 4 is empty: a hash and nothing else
    CHECK(set.erase(3) == 1);
    CHECK(set.elements() == std::vector{7});
    using namespace std::string_view_literals;
    const auto all = kinds(s);
    CHECK(std::vector(all.begin() + static_cast<std::ptrdiff_t>(before), all.end()) ==
          std::vector{"hash"sv, "compare"sv, "compare"sv, "unlink"sv, "free"sv, // 42
                      "hash"sv,                                                 // 9
                      "hash"sv, "compare"sv, "unlink"sv, "free"sv});            // 3
    using data = std::vector<std::pair<std::string, hv::trace::value>>;
    const auto& e = s.events();
    CHECK(e[before].data[4] ==
          std::pair<std::string, hv::trace::value>{"function", std::string{"erase"}});
    // Blocks: 1 the buckets, 2 node 42, 3 node 7, 4 node 3. 42 was last, after 7.
    CHECK(e[before + 3].data == data{{"block", std::int64_t{2}},
                                     {"bucket", std::int64_t{2}},
                                     {"after", std::int64_t{3}},
                                     {"next", std::int64_t{0}}});
    CHECK(e[before + 4].data == data{{"block", std::int64_t{2}},
                                     {"value", std::int64_t{42}},
                                     {"bytes", std::int64_t{16}}});
    // 3 was first in the list and alone in bucket 3, so bucket 2 now starts at the list head.
    CHECK(e[before + 8].data == data{{"block", std::int64_t{4}},
                                     {"bucket", std::int64_t{3}},
                                     {"after", std::int64_t{0}},
                                     {"next", std::int64_t{3}}});
    set.insert(2); // bucket 2's head must be the list head again: 2 goes in front of 7
    CHECK(set.elements() == std::vector{2, 7});
}

TEST_CASE("a lookup in an empty set still hashes the key, as _M_locate does for int") {
    const hv::trace::session s;
    hv::unordered_set<int> set;
    CHECK_FALSE(set.find(5));
    CHECK(set.count(5) == 0);
    CHECK_FALSE(set.contains(5));
    using namespace std::string_view_literals;
    CHECK(kinds(s) == std::vector{"call"sv, "hash"sv, "hash"sv, "hash"sv});
    CHECK(s.events()[2].data[4] ==
          std::pair<std::string, hv::trace::value>{"function", std::string{"count"}});
}

TEST_CASE("a hash of a negative key is its 64-bit two's complement, written as a string") {
    const hv::trace::session s;
    hv::unordered_set<int> set;
    set.insert(-1);
    CHECK(s.events()[1].data[1].second == hv::trace::value{std::string{"18446744073709551615"}});
}

TEST_CASE("passing the load factor rehashes: allocate, relink every node, free, then link") {
    const hv::trace::session s;
    hv::unordered_set<int> set(5);
    for (const int key : {10, 11, 12, 13, 14}) {
        set.insert(key);
    }
    const auto before = s.events().size();
    set.insert(15);
    CHECK(set.bucket_count() == 11);
    using namespace std::string_view_literals;
    const auto all = kinds(s);
    CHECK(std::vector(all.begin() + static_cast<std::ptrdiff_t>(before), all.end()) ==
          std::vector{"hash"sv, "compare"sv, "alloc"sv, "rehash"sv, "alloc"sv, "link"sv, "link"sv,
                      "link"sv, "link"sv, "link"sv, "free"sv, "link"sv});
}

TEST_CASE("the first rehash out of the single bucket frees nothing") {
    const hv::trace::session s;
    hv::unordered_set<int> set;
    set.insert(1);
    CHECK(set.bucket_count() == 13);
    using namespace std::string_view_literals;
    CHECK(kinds(s) == std::vector{"call"sv, "hash"sv, "alloc"sv, "rehash"sv, "alloc"sv, "link"sv});
}

TEST_CASE("typed calls run on the model, each announced by a call event") {
    const hv::trace::session s;
    REQUIRE_FALSE(hv::hash_set_examples::run_calls("s.insert(42); s.find(42); s.erase(9);"));
    using namespace std::string_view_literals;
    CHECK(kinds(s) == std::vector{"call"sv, "alloc"sv,                     // s(5)
                                  "call"sv, "hash"sv, "alloc"sv, "link"sv, // insert(42)
                                  "call"sv, "hash"sv, "compare"sv,         // find(42)
                                  "call"sv, "hash"sv});                    // erase(9)
    CHECK(hv::hash_set_examples::run_calls("s.insert(1);\ns.insrt(4);") ==
          hv::calls::error{.message = "s.insrt is not a call this model has. It has insert, "
                                      "erase, find, count, contains, reserve, rehash.",
                           .where = {.from = 15, .to = 20}});
}

// The programs the page draws, as in visual.ts, each checked against a snapshot that the visual's
// tests replay. After an intended change to the events, rerun with HV_UPDATE_SNAPSHOTS=1 and
// explain the snapshot diff in the pull request.
TEST_CASE("the page's programs match their snapshots") {
    struct example {
        std::string_view program;
        std::string_view file;
    };
    // The default program: the sixth key makes the table rehash. Then three keys in bucket 2, so
    // find walks the chain and erase unlinks from its end.
    const auto [program, file] = GENERATE(
        example{"s.insert(42);\ns.insert(7);\ns.insert(19);\ns.insert(3);\ns.insert(12);\ns.insert("
                "30);",
                "basic.json"},
        example{
            "s.insert(42);\ns.insert(7);\ns.insert(12);\ns.find(7);\ns.erase(42);\ns.contains(42);",
            "find_erase.json"});
    const hv::trace::session s;
    REQUIRE_FALSE(hv::hash_set_examples::run_calls(program));

    const auto snapshot =
        std::filesystem::path{std::source_location::current().file_name()}.parent_path() /
        "snapshots" / file;
    if (std::getenv("HV_UPDATE_SNAPSHOTS") != nullptr) {
        std::ofstream{snapshot} << s.json();
    }
    CHECK(read_file(snapshot) == s.json());
}
