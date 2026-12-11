# ADR 0002: Trace format

- Status: accepted
- Date: 2026-12-05

## Context

Instrumented C++ records what it does, and the site replays that record as the visual, the
highlighted code line, the caption and the cost counters (blueprint, _Technical architecture_). The
C++ writer and the TypeScript renderer are built and tested separately, so the format between them
must be written down once and checked on both sides.

## Decision

**One JSON document per run**, defined by `engine/trace/trace.schema.json` (JSON Schema 2020-12):

```json
{
  "version": 1,
  "events": [
    {
      "kind": "compare",
      "file": "content/ds/hash-set/impl.hpp",
      "line": 48,
      "data": { "lhs": 55, "rhs": 42, "equal": false }
    }
  ]
}
```

- **Events are steps.** The array order is the order things happened, and one event is one step
  (blueprint rule 4). There is no timestamp or sequence number to drift from that order.
- **`kind`** is one of a fixed list: `alloc`, `free`, `hash`, `compare`, `link`, `unlink`, `rehash`, `copy`,
  `move`, `swap`, `write`, `visit`, `push`, `pop`, `call`, `return`.
- **`file` and `line`** come from `std::source_location` at the emitting call. The emit function
  takes it as a defaulted parameter, which C++ evaluates at the call site, so no macro is needed.
  The blueprint allows one trace macro; the code uses none. Builds pass `-ffile-prefix-map` so `file`
  is repository-relative, which "view source" turns into a GitHub link.
- **`data`** is a flat object of named scalars: integer, string or boolean. Integers must stay within
  ±(2^53 − 1), the range JavaScript numbers hold exactly; wider values, such as 64-bit hashes, are
  written as decimal strings. Flat data keeps the writer small and every value directly printable in
  a caption.
- **Which fields a kind carries** is added to the schema by the first topic that uses the kind. Until
  then `data` is open. The vector topic added `alloc` and `free`: both carry `block` (an id within
  the run, from 1) and `bytes` (on the reference platform, as the model computes it). The hash set
  topic added `hash` (`key`, `hash` as a decimal string, `bucket`), `link` (the `block` a pointer
  now leads to; the string topic allowed block 0, storage inside the object itself, for a
  string's local buffer) and `rehash` (`buckets` and `previous`). `compare` stays open: linear search and
  the hash set compare different things. These rules
  constrain values, not the shape of an event, so the generated TypeScript types leave them out and
  only the validator checks them.

**Limit.** A session keeps at most 10,000 events (blueprint: traces stop at about 10,000) and then
sets `truncated`, so the page can say the run was cut short and switch to aggregate views.

**Versioning.** `version` is the major version. Adding a kind, an optional field or a per-kind field
specification keeps version 1. Removing or renaming anything, or changing what a value means, bumps
it, and the reader rejects versions it does not know.

**Single source of truth.** The schema is the contract:

- TypeScript types in `engine/trace/types/trace.ts` are generated from it with
  json-schema-to-typescript, and `engine/trace/types/validate.js` is the schema compiled by Ajv into a
  dependency-free validator the browser runs on every trace (`pnpm generate`); CI fails if either
  committed file is stale.
- The C++ writer's output is compared against committed snapshots in `engine/trace/tests/snapshots/`,
  and the TypeScript tests validate every snapshot against the schema with Ajv. Together they check
  that the C++ emits valid traces without a JSON Schema library in C++.
- Hand-written fixtures in `engine/trace/tests/fixtures/` pin down what the schema accepts and rejects.

## Consequences

- A change to the format is a change to one file, and both sides fail their tests until they follow it.
- Repeating `file` on every event costs bytes; traces are capped at about 10,000 events (blueprint),
  and the field can move to a file table in a later major version if size matters.
- Per-kind payloads are only as precise as the schema has been made so far; the renderer must treat
  `data` fields of an unspecified kind as optional.
