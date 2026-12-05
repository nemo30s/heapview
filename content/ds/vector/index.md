## How it works

A `std::vector` stores its elements contiguously in one heap block, so element `i` is found by
pointer arithmetic in constant time. When `push_back` needs more room than the block's capacity, the
vector allocates a larger block, moves or copies the elements into it and frees the old one. That
reallocation is linear in the size, but it happens rarely enough that `push_back` is amortized
constant. Inserting or erasing anywhere else shifts every element after that position.

The step-by-step walkthrough of a reallocation is added with the vector topic
([#7](https://github.com/nemo30s/heapview/issues/7)).

## When to use it, and when not

Use it as the default sequence: contiguous memory makes iteration fast and indexing constant time.
Pick something else when you need pointers to elements to stay valid while the container grows, or
when you insert and erase in the middle more often than you read.

## Gotchas

- A reallocation invalidates every iterator, pointer and reference to the elements.
- `reserve(n)` allocates capacity for `n` elements up front, so the next pushes up to that size do not
  reallocate.
- `erase` and `insert` invalidate iterators at and after the position they change.
