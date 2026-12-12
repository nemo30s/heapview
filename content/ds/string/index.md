---
story:
  - title: Short text lives inside the object
    text: >-
      `std::string s = "Hello, heap"` is 32 bytes on the stack: a pointer, the size, and a 16-byte
      buffer. The 11 chars and the `'\0'` after them fit in that buffer, so nothing is allocated,
      and the pointer points back into `s` itself.
    plays: s
  - title: Exactly full
    text: >-
      Each `push_back` writes the char and moves the `'\0'` one cell right. After `'w'` the string
      is "Hello, heapview", 15 chars: the buffer holds 15 and its terminator, so it is now full.
    code: "s.push_back('w');  // size 15 of 15"
    plays: push_back('w')
  - title: The 16th char moves the text out
    text: >-
      `'!'` does not fit. The string allocates a heap block for 30 chars, at least twice the old 15,
      plus 1 byte for `'\0'`, and copies the 15 chars out of the object. The pointer now leads to
      the heap, and the 16 bytes inside `s` hold the capacity instead of chars.
    code: "s.push_back('!');  // 31 B on the heap"
    plays: push_back('!')
  - title: pop_back keeps the block
    text: >-
      `pop_back()` writes `'\0'` over the last char and the size drops to 15. The capacity stays
      30: removing chars never frees memory by itself.
    plays: pop_back()
  - title: shrink_to_fit moves it back
    text: >-
      15 chars fit inside the object again, so `shrink_to_fit()` copies them and the `'\0'` back
      into the buffer, frees the heap block, and points `s` at itself. Type more `push_back` calls
      past 30 chars to watch the heap block double.
    code: "s.shrink_to_fit();  // back inside s"
    plays: shrink_to_fit()
---

## When to use it, and when not

Use it for any text you build, change or own: names, lines read from input, messages. Short strings
cost no allocation at all, and longer ones grow like a vector. To read text you do not own, such as
a function parameter, take a `std::string_view`: it points at chars without copying them.

## Watch out for

- A pointer from `c_str()` or `data()`, or a reference to a char, dangles after any call that may
  move the chars: `push_back`, `reserve`, `shrink_to_fit`. Short strings move too, out of the object
  and back.
- Moving or swapping a short string copies its chars, since they live inside the object; only a
  heap string hands over its block.
- `s[i]` does not check `i`. `s[s.size()]` is the `'\0'` and may be read, but anything past it, or
  writing anything but `'\0'` there, is undefined behaviour. Use `at(i)` when the index comes from
  input.
- `reserve(n)` may give more than `n`: libstdc++ rounds a small increase up to twice the old
  capacity.
