---
story:
  - title: A pointer and a length
    text: >-
      "Hello, heapview!" is 16 chars, one more than fit inside `s`, so `s` keeps them in heap block
      1. `std::string_view sv = s` copies none of them: `sv` is 16 bytes on the stack, a length, 16,
      and a pointer to the first char of `s`.
    code: "std::string_view sv = s;  // 16 B, no chars copied"
    plays: sv
  - title: Narrowing moves the window
    text: >-
      `remove_prefix(7)` moves the pointer 7 chars forward and takes 7 off the length: `sv` is now
      "heapview!". Nothing moves in memory. Only the view's two fields change, so it costs the same
      for 9 chars or 9 million.
    code: "sv.remove_prefix(7);  // \"heapview!\""
    plays: sv.remove_prefix(7)
  - title: The end moves too
    text: >-
      `remove_suffix(1)` only shortens the length, so `sv` is "heapview". The `'!'` after it is still
      there, in `s`. A view has no `'\0'` of its own, so `sv[8]` is not allowed even though a char
      sits there.
    plays: sv.remove_suffix(1)
  - title: Same bytes, two names
    text: >-
      `sv[0]` reads index 7 of block 1, the same byte as `s[7]`. When `s[7] = 'H'` writes it, `sv`
      sees the change at once: there is only one copy of the chars, and `s` owns it.
    code: "s[7] = 'H';  // sv now reads \"Heapview\""
    plays: s[7] = 'H'
  - title: The owner moves, the view dangles
    text: >-
      `sv[0]` reads `'H'` now. Then `s` is full, so `push_back('?')` copies the chars to a block twice the size and frees block 1.
      Nobody tells `sv`: it still points into the freed block. Reading `sv[0]` now is undefined
      behaviour. Try the "Read a dangling view" preset to see the run stop there.
    code: "s.push_back('?');  // sv now dangles"
    plays: s.push_back('?')
---

## When to use it, and when not

Take a `std::string_view` as a function parameter when the function only reads text: it accepts a
`std::string`, a literal or part of either, and copies nothing. `std::span<int>` does the same for
ints in a vector or an array: a pointer and a length, 16 B. Keep a `std::string` when you store the
text or keep it past the call.

## Watch out for

- A view does not keep its chars alive. When the owner grows, shrinks or goes away, the view
  dangles, and nothing warns you. Never return a view of a local string, or keep one past a call
  that may change its owner.
- `std::string_view sv = std::string("temp");` dangles at once: the temporary string is destroyed
  at the end of the line.
- A view has no `'\0'` after its last char, so do not pass `sv.data()` to a C function that expects
  one.
- `sv[i]` does not check `i`. `remove_prefix(n)` and `remove_suffix(n)` with `n` past the size are
  undefined behaviour too.
