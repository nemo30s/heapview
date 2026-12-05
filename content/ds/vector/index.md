## How it works

A `std::vector` stores its elements contiguously in one heap block, so element `i` is found by
pointer arithmetic in constant time. When `push_back` needs more room than the block's capacity, the
vector allocates a larger block, moves or copies the elements into it and frees the old one. That
reallocation is linear in the size, but it happens rarely enough that `push_back` is amortized
constant. Inserting or erasing anywhere else shifts every element after that position.

The player above pushes 3, 1, 4, 1, 5 onto an empty `std::vector<int>`. In libstdc++ 16 a full
vector grows to `size + max(size, 1)`: capacity 1, then 2, 4 and 8, each new block twice the size of
the one before.

1. The vector object itself is 24 bytes on the stack: three pointers, `_M_start`, `_M_finish` and
   `_M_end_of_storage`, all null until the first push ([step 1](?view=memory&step=1)).
2. When `push_back(4)` finds the vector full, it allocates a block of 4 ints, 16 bytes
   ([step 10](?view=memory&step=10)). The old block is still there and the header still points at it.
3. The new element is constructed first, at index 2 of the new block ([step 11](?view=memory&step=11)),
   so if that throws, the vector is left as it was.
4. The old elements are relocated into the new block ([steps 12 and 13](?view=memory&step=12)). For a
   trivially copyable type such as `int`, libstdc++ does this with one `memmove`; the picture shows it
   one element at a time.
5. The old block is freed ([step 14](?view=memory&step=14)). Any pointer, reference or iterator into it
   now dangles.
6. Only then do the three pointers move to the new block ([step 15](?view=memory&step=15)).
7. The next push finds a spare slot and just writes ([step 16](?view=memory&step=16)): no allocation
   and no copy. That is why `push_back` is amortized constant: n pushes copy fewer than 2n elements in
   total.

## When to use it, and when not

Use it as the default sequence: contiguous memory makes iteration fast and indexing constant time.
Pick something else when you need pointers to elements to stay valid while the container grows, or
when you insert and erase in the middle more often than you read.

## Gotchas

- A reallocation invalidates every iterator, pointer and reference to the elements.
- `reserve(n)` allocates capacity for `n` elements up front, so the next pushes up to that size do not
  reallocate.
- `erase` and `insert` invalidate iterators at and after the position they change.
