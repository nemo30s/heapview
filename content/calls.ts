import type { TraceEvent } from "@heapview/trace";
import type { Operation } from "./types";

/**
 * Reads the reader's program and the trace its calls make, the same way in every topic: an
 * example's runner announces the constructor as a `call`, then each statement as a `call` with its
 * `statement`, `function` and `argument`, followed by its work. A subscript, `a[2];` or
 * `a[2] = 7;`, is the function `operator[]` with the index as its argument and the assigned
 * `value`, and is named `[2]` or `[2] = 7`. A char argument or value is recorded as written, such
 * as `'h'`, so a call is named `push_back('h')`.
 */

/** A char literal such as `'h'`, `' '` or `'\''`, which may hold any of `)];=` and spaces. */
const char = String.raw`'(?:\\.|[^'\\])*'`;

/** The integer field `name` of an event; a trace without it is a bug in the model. */
export function int(event: TraceEvent, name: string): number {
  const v = event.data[name];
  if (typeof v !== "number") throw new TypeError(`${event.kind} event has no integer ${name}`);
  return v;
}

/** The name of a subscript, `[2]`, or of an assignment through one, `[2] = 7`. */
const subscript = (index: string, value: string | undefined) =>
  value === undefined ? `[${index}]` : `[${index}] = ${value}`;

/**
 * The calls a program makes, such as `push_back(3)` or `[2] = 7`, as written; the parser in C++
 * checks them.
 */
export function callsIn(program: string): string[] {
  const call = String.raw`\.\s*(\w+)\s*\(\s*((?:${char}|[^)'])*?)\s*\)`;
  const subscripted = String.raw`\[\s*([^\]]*?)\s*\](?:\s*=\s*(${char}|[^;\s]+))?`;
  return [...program.matchAll(new RegExp(`${call}|${subscripted}`, "g"))].map((m) =>
    m[1] === undefined ? subscript(m[3] ?? "", m[4]) : `${m[1]}(${m[2]})`,
  );
}

/** The statement call whose work includes `events[i]`. */
export function statementOf(events: readonly TraceEvent[], i: number): TraceEvent | undefined {
  return events
    .slice(0, i + 1)
    .findLast((e) => e.kind === "call" && e.data["statement"] !== undefined);
}

/**
 * The operations of a trace: the constructor, named `declared`, such as `s(5)`, then one operation
 * per statement, from its `call` to the next.
 */
export function operationsFrom(declared: string): (events: readonly TraceEvent[]) => Operation[] {
  return (events) => {
    const starts = events.flatMap((e, i) => {
      if (e.kind !== "call") return [];
      if (e.data["statement"] === undefined) return [{ name: declared, first: i + 1 }];
      const argument = e.data["argument"];
      if (e.data["function"] === "operator[]") {
        const value = e.data["value"];
        const name = subscript(String(argument), value === undefined ? undefined : String(value));
        return [{ name, first: i + 1 }];
      }
      return [{ name: `${String(e.data["function"])}(${argument ?? ""})`, first: i + 1 }];
    });
    return starts.map((s, j) => ({ ...s, last: (starts[j + 1]?.first ?? events.length + 1) - 1 }));
  };
}

/**
 * Writes calls such as `push(3) pop()`, or subscripts such as `[2]=7 [2]`, as a program on
 * `object`, one statement per line. Calls are split at spaces outside char literals, so
 * `push_back(' ')` is one call.
 */
export function programOn(object: string): (calls: string) => string {
  return (calls) =>
    [...calls.matchAll(new RegExp(`(?:${char}|\\S)+`, "g"))]
      .map((m) => m[0])
      .map((c) => (c.startsWith("[") ? `${object}${c.replace("=", " = ")};` : `${object}.${c};`))
      .join("\n");
}
