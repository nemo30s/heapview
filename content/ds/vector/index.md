---
story:
  - title: One block, elements side by side
    text: >-
      A vector keeps its elements next to each other in one block of heap memory. The first
      push_back allocates a block with room for one int and writes 3 into it.
    code: "v.push_back(3);  // capacity 1"
    plays: push_back(3)
  - title: Full? Allocate a bigger block
    text: >-
      The block is full, so the vector allocates a new one twice the size, writes 1, moves 3
      across and frees the old block. The elements have to stay side by side, so the block cannot
      simply grow where it is.
    code: "v.push_back(1);  // 1 → 2 slots"
    plays: push_back(1)
  - title: Room to spare
    text: >-
      4 needs a third slot, so the vector doubles again, to 4. The next 1 then goes straight into a
      spare slot: no allocation and nothing to move. Spare capacity is what makes most push_backs
      cheap.
    code: "v.push_back(1);  // fits in spare capacity"
    plays: push_back(1)
  - title: Doubling again
    text: >-
      5 finds the block full once more: 8 slots this time, and four elements to move. Every growth
      moves everything, but it doubles the room, so growths get rarer as the vector gets bigger.
    code: "v.push_back(5);  // 4 → 8 slots"
    plays: push_back(5)
  - title: Why it is fast
    text: >-
      Because the capacity doubles, n push_backs move fewer than 2n elements in all: constant time
      on average, called amortized O(1). Elements side by side are also quick to read in order.
      The catch: a push_back that grows moves every element, so pointers and iterators into the
      old block stop being valid.
---

## When to use it, and when not

Use it as the default sequence: contiguous memory makes iteration fast and indexing constant time.
Pick something else when you need pointers to elements to stay valid while the container grows, or
when you insert and erase in the middle more often than you read.

## Watch out for

- A reallocation invalidates every iterator, pointer and reference to the elements.
- `reserve(n)` allocates capacity for `n` elements up front, so the next pushes up to that size do not
  reallocate.
- `erase` and `insert` invalidate iterators at and after the position they change.
