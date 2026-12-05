---
story:
  - title: A bucket for every key
    text: >-
      A hash set keeps an array of buckets. To store a key it turns the key into a number, its
      hash, and divides by the number of buckets. The remainder picks the bucket.
    code: "s.insert(42);  // 42 % 5 = 2"
    plays: insert(42)
  - title: Two keys, one bucket
    text: >-
      7 % 5 is also 2. Two keys landing in the same bucket is called a collision. The set compares
      7 with the key already there, sees it is new, and puts it at the front of that bucket.
    code: "s.insert(7);   // 7 % 5 = 2 again"
    plays: insert(7)
  - title: Longer chains, more checks
    text: >-
      19 and 3 get buckets of their own. Then 12 also lands in bucket 2 and has to be compared
      with both 7 and 42. Every extra key in a bucket is extra work, so a hash set keeps its
      buckets short.
    code: "s.insert(12);  // 2 comparisons"
    plays: insert(12)
  - title: Too full? Grow, and sort every key again
    text: >-
      Adding 30 would put 6 keys in 5 buckets. Instead the set makes a bigger array of 11 buckets
      and puts every key in its new bucket, since a key's bucket depends on the bucket count. The
      keys' nodes stay where they are in memory; only the links change.
    code: "s.insert(30);  // 5 → 11 buckets"
    plays: insert(30)
  - title: Why it is fast
    text: >-
      Now no bucket holds more than 2 keys. To find a key, the set works out one bucket and checks
      a key or two, however many keys it holds. That is what O(1) on average means. The catch: if
      many keys share one bucket, it slows down to checking them all.
---

## How it works

A `std::unordered_set` keeps each key in a node of its own and finds it by hashing. The player
above inserts 42, 7, 19, 3, 12, 30 into a set made with a hint of 5 buckets.

1. `std::hash<int>` returns the key itself, so the bucket is the key modulo the bucket count:
   42 % 5 = 2 ([step 3](?step=3)).
2. 7 % 5 is also 2: a collision. The insert compares 7 with every key already in bucket 2, here
   only 42 ([step 7](?step=7)), then links the new node at the front of the bucket
   ([step 9](?step=9)). Bucket 2 then holds two keys, so 12 takes two comparisons
   ([steps 17 and 18](?step=17)). Long chains are what make the worst case O(n).
3. A sixth key would put 6 keys in 5 buckets, past the maximum load factor of 1, so the set
   rehashes ([step 23](?step=23)). It allocates 11 buckets, the first prime at least twice 5, and
   relinks every node, because a key's bucket depends on the bucket count
   ([steps 25 to 29](?step=25)). Then it frees the old array ([step 30](?step=30)). The nodes
   themselves never move.
4. The Memory view shows libstdc++'s layout ([step 20](?view=memory&step=20)). All nodes form one
   singly linked list, and a bucket points at the node _before_ its first key, or at
   `_M_before_begin` inside the set. Iteration follows the list, not the buckets.

Without the hint, the first insert allocates 13 buckets and the first rehash comes with the 14th
key.

## When to use it, and when not

Use it to test membership or remove duplicates when order does not matter: find and insert take
constant time on average. Use `std::set` when you need the keys in order or a guaranteed
O(log n). For a small set that is mostly read, a sorted `std::vector` is contiguous and often
faster. When one allocation per key is too costly, use an open-addressing hash set instead.

## Gotchas

- Iteration order is unspecified, and a rehash changes it: compare the order before
  [step 23](?view=memory&step=22) with the order at the end ([step 31](?view=memory&step=31)).
- A rehash invalidates every iterator, but pointers and references to keys stay valid.
- `reserve(n)` before inserting n keys avoids the rehashes on the way.
- A poor hash puts many keys in one bucket, and every insert then compares against all of them.
  `std::hash<int>` is the identity, so keys that differ by a multiple of the bucket count collide.
- Each key is its own allocation: for `int`, a 16-byte node on libstdc++ (x86-64), plus whatever
  the allocator adds.
