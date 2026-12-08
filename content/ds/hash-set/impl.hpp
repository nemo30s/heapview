#pragma once

/// @file
/// hv::unordered_set models std::unordered_set from libstdc++ 16 and records what it does: every
/// hash, key comparison, allocation, link and rehash is one trace event, so one step. The table
/// keeps one singly linked list of all nodes; a bucket points at the node *before* its first node,
/// or at _M_before_begin, the list head inside the set object (bits/hashtable.h). Lookups follow
/// _M_locate, which in libstdc++ 16 hashes every key: the linear scan it keeps for small tables
/// applies only to slow hashes, never to int (__small_size_threshold is 0). Bucket counts
/// follow _Prime_rehash_policy (src/c++11/hashtable_c++0x.cc) with the default max_load_factor 1.

#include <hv/reference.hpp>
#include <hv/trace.hpp>

#include <algorithm>
#include <array>
#include <concepts>
#include <cstddef>
#include <cstdint>
#include <limits>
#include <optional>
#include <span>
#include <stdexcept>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

namespace hv {

/// Bytes of a std::unordered_set object on the reference platform: _M_buckets, _M_bucket_count,
/// _M_before_begin, _M_element_count, _M_rehash_policy (a float and a size_t) and _M_single_bucket.
inline constexpr std::size_t unordered_set_header_bytes = 7 * pointer_bytes;

/// Bytes of one node on the reference platform: the next pointer, then the key, padded to the
/// pointer's alignment. libstdc++ caches no hash code for keys whose std::hash is fast, like int.
template <typename Key>
inline constexpr std::size_t unordered_set_node_bytes =
    (pointer_bytes + reference_size<Key> + pointer_bytes - 1) / pointer_bytes * pointer_bytes;

namespace detail {

// The first 256 entries of libstdc++'s __prime_list (src/shared/hashtable-aux.cc), every prime
// a bucket count can take below 2^32.
inline constexpr std::array<std::uint64_t, 256> prime_list{
    2,          3,          5,          7,          11,         13,         17,         19,
    23,         29,         31,         37,         41,         43,         47,         53,
    59,         61,         67,         71,         73,         79,         83,         89,
    97,         103,        109,        113,        127,        137,        139,        149,
    157,        167,        179,        193,        199,        211,        227,        241,
    257,        277,        293,        313,        337,        359,        383,        409,
    439,        467,        503,        541,        577,        619,        661,        709,
    761,        823,        887,        953,        1031,       1109,       1193,       1289,
    1381,       1493,       1613,       1741,       1879,       2029,       2179,       2357,
    2549,       2753,       2971,       3209,       3469,       3739,       4027,       4349,
    4703,       5087,       5503,       5953,       6427,       6949,       7517,       8123,
    8783,       9497,       10273,      11113,      12011,      12983,      14033,      15173,
    16411,      17749,      19183,      20753,      22447,      24281,      26267,      28411,
    30727,      33223,      35933,      38873,      42043,      45481,      49201,      53201,
    57557,      62233,      67307,      72817,      78779,      85229,      92203,      99733,
    107897,     116731,     126271,     136607,     147793,     159871,     172933,     187091,
    202409,     218971,     236897,     256279,     277261,     299951,     324503,     351061,
    379787,     410857,     444487,     480881,     520241,     562841,     608903,     658753,
    712697,     771049,     834181,     902483,     976369,     1056323,    1142821,    1236397,
    1337629,    1447153,    1565659,    1693859,    1832561,    1982627,    2144977,    2320627,
    2510653,    2716249,    2938679,    3179303,    3439651,    3721303,    4026031,    4355707,
    4712381,    5098259,    5515729,    5967347,    6456007,    6984629,    7556579,    8175383,
    8844859,    9569143,    10352717,   11200489,   12117689,   13109983,   14183539,   15345007,
    16601593,   17961079,   19431899,   21023161,   22744717,   24607243,   26622317,   28802401,
    31160981,   33712729,   36473443,   39460231,   42691603,   46187573,   49969847,   54061849,
    58488943,   63278561,   68460391,   74066549,   80131819,   86693767,   93793069,   101473717,
    109783337,  118773397,  128499677,  139022417,  150406843,  162723577,  176048909,  190465427,
    206062531,  222936881,  241193053,  260944219,  282312799,  305431229,  330442829,  357502601,
    386778277,  418451333,  452718089,  489790921,  529899637,  573292817,  620239453,  671030513,
    725980837,  785430967,  849749479,  919334987,  994618837,  1076067617, 1164186217, 1259520799,
    1362662261, 1474249943, 1594975441, 1725587117, 1866894511, 2019773507, 2185171673, 2364114217,
    2557710269, 2767159799, 2993761039, 3238918481, 3504151727, 3791104843, 4101556399, 4294967291,
};

} // namespace detail

/// A hash set of integers that keeps its buckets and nodes the way libstdc++ 16 does.
template <std::integral Key>
    requires(reference_size<Key> > 0)
class unordered_set {
public:
    /// One bucket inside the object itself, _M_single_bucket, so no allocation yet.
    unordered_set() { constructed(); }

    /// Allocates the bucket count _Prime_rehash_policy picks for `bucket_hint`, as the
    /// std::unordered_set(size_type) constructor does.
    explicit unordered_set(std::size_t bucket_hint) {
        constructed();
        const std::size_t count = next_bucket_count(bucket_hint);
        if (count > bucket_count()) {
            buckets_ = allocate_buckets(count);
        }
    }

    [[nodiscard]] std::size_t size() const noexcept { return count_; }
    [[nodiscard]] std::size_t bucket_count() const noexcept { return buckets_.heads.size(); }

    /// The bucket `key` belongs in, as std::unordered_set::bucket computes it.
    [[nodiscard]] std::size_t bucket(const Key& key) const noexcept {
        return static_cast<std::size_t>(hash(key) % bucket_count());
    }

    /// The keys in iteration order: the order of the node list.
    [[nodiscard]] std::vector<Key> elements() const {
        std::vector<Key> keys;
        for (std::size_t n = first_; n != none; n = nodes_[n].next) {
            keys.push_back(nodes_[n].key);
        }
        return keys;
    }

    /// Inserts `key` unless an equal key is there; returns whether it did. Like libstdc++'s
    /// _M_insert_unique: hash, compare against the bucket's chain, allocate the node, rehash if
    /// the new size would pass the load factor, then link the node at the front of its bucket.
    bool insert(const Key& key) {
        std::size_t index = hashed(key, "insert");
        if (find_before(index, key)) {
            return false;
        }
        const std::size_t n = allocate_node(key);
        if (const auto grow = need_rehash(1)) {
            rehash_to(*grow);
            index = bucket(key);
        }
        link_at_bucket_front(index, n);
        ++count_;
        return true;
    }

    /// The key equal to `key`, if the set holds one. std::unordered_set::find returns an iterator;
    /// the model has none, so it returns the key it found.
    [[nodiscard]] std::optional<Key> find(const Key& key) { return locate(key, "find"); }

    /// 1 if the set holds `key`, else 0: find, as libstdc++'s count does for unique keys.
    [[nodiscard]] std::size_t count(const Key& key) { return locate(key, "count") ? 1 : 0; }

    /// Whether the set holds `key`: find, as std::unordered_set::contains does.
    [[nodiscard]] bool contains(const Key& key) { return locate(key, "contains").has_value(); }

    /// Removes `key` if the set holds it; returns how many keys it removed, 0 or 1. Like
    /// libstdc++'s erase(const key_type&): _M_locate, then _M_erase unlinks and frees the node.
    /// The bucket array never shrinks.
    std::size_t erase(const Key& key) {
        const std::size_t index = hashed(key, "erase");
        const auto before = find_before(index, key);
        if (!before) {
            return 0;
        }
        unlink_after(index, *before);
        return 1;
    }

    /// Sets the bucket count to at least `count`, and enough for the size, as
    /// std::unordered_set::rehash does; does nothing if that is the current count.
    void rehash(std::size_t count) {
        const std::size_t saved = next_resize_;
        count = next_bucket_count(std::max(size() + 1, count));
        if (count == bucket_count()) {
            // libstdc++'s _Rehash_guard restores the policy when nothing was rehashed.
            next_resize_ = saved;
            return;
        }
        rehash_to(count);
    }

    /// Makes room for `n` keys without a rehash: with max_load_factor 1, rehash(n).
    void reserve(std::size_t n) { rehash(n); }

private:
    struct node {
        Key key;
        std::int64_t id;
        std::size_t next;
    };

    // A bucket array: heads[b] is the node before bucket b's first node, `before_begin`, or `none`.
    // id 0 is _M_single_bucket, inside the object rather than on the heap.
    struct bucket_array {
        std::vector<std::size_t> heads;
        std::int64_t id = 0;
    };

    static constexpr std::size_t none = std::numeric_limits<std::size_t>::max();
    static constexpr std::size_t before_begin = none - 1;

    static std::int64_t wide(std::integral auto n) { return static_cast<std::int64_t>(n); }

    // std::hash<int> is the value converted to size_t; on the reference platform that is 64 bits.
    static std::uint64_t hash(const Key& key) noexcept {
        return static_cast<std::uint64_t>(static_cast<std::int64_t>(key));
    }

    void constructed() {
        trace::emit(trace::kind::call, {{"function", "unordered_set"},
                                        {"header_bytes", wide(unordered_set_header_bytes)},
                                        {"node_bytes", wide(unordered_set_node_bytes<Key>)},
                                        {"key_bytes", wide(reference_size<Key>)},
                                        {"pointer_bytes", wide(pointer_bytes)}});
    }

    // The id a link event names for what a node follows: 0 for _M_before_begin.
    [[nodiscard]] std::int64_t id_of(std::size_t before) const {
        return before == before_begin ? 0 : nodes_[before].id;
    }

    std::size_t& next_of(std::size_t before) {
        return before == before_begin ? first_ : nodes_[before].next;
    }

    // Hashes `key` for the public call `function`, which the event names so the visual can tell
    // an insert from a lookup or an erase; returns the key's bucket.
    std::size_t hashed(const Key& key, std::string_view function) {
        const std::size_t index = bucket(key);
        trace::emit(trace::kind::hash, {{"key", wide(key)},
                                        {"hash", std::to_string(hash(key))},
                                        {"bucket", wide(index)},
                                        {"buckets", wide(bucket_count())},
                                        {"function", std::string{function}}});
        return index;
    }

    // _M_locate for a lookup: hash, then search the key's bucket.
    std::optional<Key> locate(const Key& key, std::string_view function) {
        const std::size_t index = hashed(key, function);
        if (find_before(index, key)) {
            return key;
        }
        return std::nullopt;
    }

    // _M_find_before_node: walk bucket `index` while the nodes still belong to it, and return the
    // node before the one holding `key`, if any.
    std::optional<std::size_t> find_before(std::size_t index, const Key& key) {
        std::size_t before = buckets_.heads[index];
        if (before == none) {
            return std::nullopt;
        }
        for (std::size_t n = next_of(before);; before = n, n = nodes_[n].next) {
            const bool equal = nodes_[n].key == key;
            trace::emit(trace::kind::compare,
                        {{"lhs", wide(key)}, {"rhs", wide(nodes_[n].key)}, {"equal", equal}});
            if (equal) {
                return before;
            }
            const std::size_t next = nodes_[n].next;
            if (next == none || bucket(nodes_[next].key) != index) {
                return std::nullopt;
            }
        }
    }

    // _M_erase: point the node before at the one after, keep every bucket pointing at the node
    // before its first (_M_remove_bucket_begin), then free the node.
    void unlink_after(std::size_t index, std::size_t before) {
        std::size_t& link = next_of(before);
        const std::size_t n = link;
        const std::size_t next = nodes_[n].next;
        const std::size_t next_index = next == none ? index : bucket(nodes_[next].key);
        std::size_t& head = buckets_.heads[index];
        if (head == before) {
            if (next == none) {
                head = none;
            } else if (next_index != index) {
                buckets_.heads[next_index] = head;
                head = none;
            }
        } else if (next_index != index) {
            buckets_.heads[next_index] = before;
        }
        link = next;
        trace::emit(trace::kind::unlink, {{"block", nodes_[n].id},
                                          {"bucket", wide(index)},
                                          {"after", id_of(before)},
                                          {"next", next == none ? 0 : nodes_[next].id}});
        trace::emit(trace::kind::free, {{"block", nodes_[n].id},
                                        {"value", wide(nodes_[n].key)},
                                        {"bytes", wide(unordered_set_node_bytes<Key>)}});
        --count_;
    }

    std::size_t allocate_node(const Key& key) {
        nodes_.push_back({key, ++blocks_, none});
        trace::emit(trace::kind::alloc, {{"block", blocks_},
                                         {"value", wide(key)},
                                         {"bytes", wide(unordered_set_node_bytes<Key>)}});
        return nodes_.size() - 1;
    }

    bucket_array allocate_buckets(std::size_t count) {
        bucket_array b{std::vector<std::size_t>(count, none), ++blocks_};
        trace::emit(
            trace::kind::alloc,
            {{"block", b.id}, {"buckets", wide(count)}, {"bytes", wide(count * pointer_bytes)}});
        return b;
    }

    // _M_insert_bucket_begin.
    void link_at_bucket_front(std::size_t index, std::size_t n) {
        std::size_t& head = buckets_.heads[index];
        const std::int64_t after = head == none ? 0 : id_of(head);
        if (head != none) {
            nodes_[n].next = next_of(head);
            next_of(head) = n;
        } else {
            // An empty bucket's node goes to the front of the whole list, so the bucket of the
            // node that was first now starts after the new one.
            nodes_[n].next = first_;
            first_ = n;
            if (nodes_[n].next != none) {
                buckets_.heads[bucket(nodes_[nodes_[n].next].key)] = n;
            }
            head = before_begin;
        }
        trace::emit(trace::kind::link,
                    {{"block", nodes_[n].id}, {"bucket", wide(index)}, {"after", after}});
    }

    // _Prime_rehash_policy::_M_next_bkt, with max_load_factor 1.
    std::size_t next_bucket_count(std::size_t n) {
        static constexpr std::array<std::uint8_t, 14> fast{2, 2,  2,  3,  5,  5,  7,
                                                           7, 11, 11, 11, 11, 13, 13};
        if (n < fast.size()) {
            if (n == 0) {
                return 1;
            }
            next_resize_ = fast.at(n);
            return next_resize_;
        }
        // Like libstdc++, the search starts at 17: smaller counts come from the table above.
        const auto candidates = std::span{detail::prime_list}.subspan<6>();
        const auto found = std::ranges::lower_bound(candidates, n);
        if (found == candidates.end()) {
            throw std::length_error("hv::unordered_set models bucket counts below 2^32");
        }
        next_resize_ = static_cast<std::size_t>(*found);
        return next_resize_;
    }

    // _Prime_rehash_policy::_M_need_rehash, with max_load_factor 1: the new bucket count, if the
    // size after inserting `n_ins` more would pass the threshold.
    std::optional<std::size_t> need_rehash(std::size_t n_ins) {
        const std::size_t n_elt = count_; // the new node is allocated, not yet counted
        if (n_elt + n_ins <= next_resize_) {
            return std::nullopt;
        }
        // The first insert sizes the table for at least 11 elements.
        const std::size_t min_buckets =
            std::max<std::size_t>(n_elt + n_ins, next_resize_ != 0 ? 0 : 11);
        if (min_buckets >= bucket_count()) {
            return next_bucket_count(std::max(min_buckets + 1, bucket_count() * 2));
        }
        next_resize_ = bucket_count();
        return std::nullopt;
    }

    // _M_rehash for unique keys: allocate the new array, relink every node in list order, free the
    // old array, then point the set at the new one.
    void rehash_to(std::size_t count) {
        trace::emit(trace::kind::rehash,
                    {{"buckets", wide(count)}, {"previous", wide(bucket_count())}});
        bucket_array next = allocate_buckets(count);
        std::size_t n = first_;
        first_ = none;
        std::size_t front_bucket = 0;
        while (n != none) {
            const std::size_t following = nodes_[n].next;
            const auto index = static_cast<std::size_t>(hash(nodes_[n].key) % count);
            std::size_t& head = next.heads[index];
            std::int64_t after = 0;
            if (head == none) {
                nodes_[n].next = first_;
                first_ = n;
                head = before_begin;
                if (nodes_[n].next != none) {
                    next.heads[front_bucket] = n;
                }
                front_bucket = index;
            } else {
                after = id_of(head);
                nodes_[n].next = next_of(head);
                next_of(head) = n;
            }
            trace::emit(trace::kind::link,
                        {{"block", nodes_[n].id}, {"bucket", wide(index)}, {"after", after}});
            n = following;
        }
        if (buckets_.id != 0) {
            trace::emit(trace::kind::free, {{"block", buckets_.id},
                                            {"buckets", wide(bucket_count())},
                                            {"bytes", wide(bucket_count() * pointer_bytes)}});
        }
        buckets_ = std::move(next);
    }

    std::vector<node> nodes_;  // every node allocated; an erased one stays here, unreachable
    std::size_t first_ = none; // _M_before_begin._M_nxt
    bucket_array buckets_{{none}, 0};
    std::size_t count_ = 0;       // _M_element_count
    std::size_t next_resize_ = 0; // _M_next_resize: the size that triggers the next rehash
    std::int64_t blocks_ = 0;
};

} // namespace hv
