---
story:
  - title: Eight cells, ready at once
    text: >-
      `std::array<int, 8> a{}` is 8 ints side by side inside `a` itself, 32 bytes on the stack. The
      `{}` sets each one to 0. Nothing is allocated, and the size 8 is part of the type: it never
      changes.
    plays: a
  - title: Write by index
    text: >-
      `a[0] = 3` writes cell 0. Cell i sits at the start of `a` plus i × 4 bytes, so finding it is
      one multiply and one add, the same for every index.
    code: "a[0] = 3;  // byte 0 of a"
    plays: "[0] = 3"
  - title: The last cell is 7
    text: >-
      Counting from 0, eight cells end at index 7. `a[7]` is the last one; `a[8]` would already be
      past the end.
    code: "a[7] = 9;  // a + 7 × 4 = byte 28"
    plays: "[7] = 9"
  - title: "[] trusts you"
    text: >-
      `a[2]` reads cell 2 without checking the index. That is why it is fast, and why a wrong index
      silently reads bytes that are not part of `a`.
    code: "a[2];  // no check"
    plays: "[2]"
  - title: at checks first
    text: >-
      `a.at(7)` compares 7 with the size 8 before reading. Past the end it throws
      `std::out_of_range` instead: the Past the end preset ends on `a.at(8)` to show it.
    code: "a.at(7);  // 7 < 8, then read"
    plays: at(7)
  - title: fill writes them all
    text: >-
      `a.fill(5)` writes 5 into every cell, first to last: 8 writes for 8 cells. That is O(n), the
      only call here that depends on the size.
    code: "a.fill(5);"
---

## When to use it, and when not

Use it when the number of elements is known when you write the code: the 4 corners of a box, the
12 months, a small lookup table. It costs nothing beyond its elements and never touches the heap.
Pick `std::vector` when the count is only known at run time or has to grow, and keep large arrays
off the stack, which is usually only a few megabytes.

## Watch out for

- `a[i]` does not check `i`. An index past the end is undefined behaviour: it may read another
  variable's bytes or crash later. Use `at(i)` when the index comes from input.
- `std::array<int, 8> a;` without `{}` leaves the ints uninitialized; reading them is undefined.
  Write `a{}` for zeros.
- The size is part of the type: `std::array<int, 8>` and `std::array<int, 9>` are different types,
  and a function taking one does not accept the other. Take a `std::span` to accept both.
