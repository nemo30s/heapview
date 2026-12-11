---
story:
  - title: A fixed row of cells
    text: >-
      A ring buffer is a queue in an array that never grows: here 8 ints inside the object itself.
      It keeps two numbers, the head (the oldest element) and the count. A push writes at head +
      count, the tail.
    code: "q.push(3);  // cell 0 + 0"
    plays: push(3)
  - title: Filling up from the left
    text: >-
      Each push writes one cell further on and adds one to the count. No allocation, no copy: the
      cells were there from the start.
    code: "q.push(9);  // cell 0 + 5"
    plays: push(9)
  - title: Pop moves the head
    text: >-
      pop() takes the oldest element, at the head, and moves the head on one cell. Nothing shifts
      left, as it would in a vector: the freed cell at the front simply stops counting.
    code: "q.pop();  // the head moves to cell 1"
    plays: pop()
  - title: Space at both ends
    text: >-
      After a second pop, cells 0 and 1 are free at the front while the tail reaches the last
      cell, 7. The queue has room, just not after its newest element.
    code: "q.push(6);  // cell 2 + 5 = 7, the last"
    plays: push(6)
  - title: Wrap around
    text: >-
      The next push goes past the last cell, so the tail wraps to cell 0: (2 + 6) − 8 = 0. The
      queue now runs from cell 2 to 7 and on into cell 0, a ring. That reuse is the whole trick.
    code: "q.push(5);  // (2 + 6) − 8 = cell 0"
---

## When to use it, and when not

Use it for a queue with a known upper size: buffers between a producer and a consumer, the last N
samples, audio and network packets. It never allocates after construction, so every push and pop
takes the same short time. Pick `std::deque` or `std::queue` when the size has no fixed bound.

## Watch out for

- A full buffer has to do something with a new element: refuse it, as here, wait, or overwrite the
  oldest one. Decide which before you write the push.
- With only a head and a tail, full and empty look the same (the two meet). Keep a count, as here,
  or leave one cell always empty.
- The elements are contiguous in memory only until the tail wraps; after that they are in two runs.
