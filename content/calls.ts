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
 * checks them. In a program on several objects, `qualified` names each call with its object, as
 * `s.push_back(3)` or `sv[2]`.
 */
export function callsIn(program: string, qualified = false): string[] {
  const call = String.raw`\.\s*(\w+)\s*\(\s*((?:${char}|[^)'])*?)\s*\)`;
  const subscripted = String.raw`\[\s*([^\]]*?)\s*\](?:\s*=\s*(${char}|[^;\s]+))?`;
  const statement = new RegExp(String.raw`(\w+)\s*(?:${call}|${subscripted})`, "g");
  return [...program.matchAll(statement)].map((m) => {
    const name = m[2] === undefined ? subscript(m[4] ?? "", m[5]) : `${m[2]}(${m[3]})`;
    return named(name, m[1], qualified);
  });
}

/** A call's name, with its object in front when `qualified`: `s.push_back(3)`, `sv[2]`. */
function named(call: string, object: unknown, qualified: boolean): string {
  if (!qualified) return call;
  return `${String(object)}${call.startsWith("[") ? "" : "."}${call}`;
}

/** The statement call whose work includes `events[i]`. */
export function statementOf(events: readonly TraceEvent[], i: number): TraceEvent | undefined {
  return events
    .slice(0, i + 1)
    .findLast((e) => e.kind === "call" && e.data["statement"] !== undefined);
}

/**
 * The operations of a trace: the constructor, named `declared`, such as `s(5)`, then one operation
 * per statement, from its `call` to the next. A program on several objects declares each, such as
 * `["s", "sv"]`, one per constructor `call` in order, and names each statement with its object.
 */
export function operationsFrom(
  declared: string | readonly string[],
): (events: readonly TraceEvent[]) => Operation[] {
  const constructors = typeof declared === "string" ? [declared] : declared;
  const qualified = typeof declared !== "string";
  return (events) => {
    let built = 0;
    const starts = events.flatMap((e, i) => {
      if (e.kind !== "call") return [];
      if (e.data["statement"] === undefined) {
        const name = constructors[Math.min(built++, constructors.length - 1)] ?? "";
        return [{ name, first: i + 1 }];
      }
      const argument = e.data["argument"];
      const object = e.data["object"];
      if (e.data["function"] === "operator[]") {
        const value = e.data["value"];
        const name = subscript(String(argument), value === undefined ? undefined : String(value));
        return [{ name: named(name, object, qualified), first: i + 1 }];
      }
      const name = `${String(e.data["function"])}(${argument ?? ""})`;
      return [{ name: named(name, object, qualified), first: i + 1 }];
    });
    return starts.map((s, j) => ({ ...s, last: (starts[j + 1]?.first ?? events.length + 1) - 1 }));
  };
}

/**
 * Writes calls such as `push(3) pop()`, or subscripts such as `[2]=7 [2]`, as a program on
 * `object`, one statement per line. Calls are split at spaces outside char literals, so
 * `push_back(' ')` is one call. With no `object`, each call names its own, as in
 * `s.push_back('!') sv[0]`, for a program on several objects.
 */
export function programOn(object?: string): (calls: string) => string {
  const statement = (c: string) => {
    if (object === undefined) return /^\w+\[/.test(c) ? `${c.replace("=", " = ")};` : `${c};`;
    return c.startsWith("[") ? `${object}${c.replace("=", " = ")};` : `${object}.${c};`;
  };
  return (calls) =>
    [...calls.matchAll(new RegExp(`(?:${char}|\\S)+`, "g"))]
      .map((m) => m[0])
      .map(statement)
      .join("\n");
}
