import type { TraceEvent } from "@heapview/trace";
import { describe, expect, it } from "vitest";
import { callsIn, int, operationsFrom, programOn, statementOf } from "./calls";

const event = (kind: TraceEvent["kind"], data: TraceEvent["data"]): TraceEvent => ({
  kind,
  file: "impl.hpp",
  line: 1,
  data,
});

// q constructed, then q.push(3) writing one cell and q.pop() freeing it.
const events: TraceEvent[] = [
  event("call", { function: "ring_buffer" }),
  event("call", { function: "push", argument: 3, statement: 0 }),
  event("write", { index: 0, value: 3 }),
  event("call", { function: "pop", statement: 1 }),
  event("pop", { index: 0, value: 3 }),
];

describe("calls", () => {
  it("reads an integer field and rejects a missing one", () => {
    expect(int(events[2] as TraceEvent, "value")).toBe(3);
    expect(() => int(events[2] as TraceEvent, "block")).toThrow("write event has no integer block");
  });

  it("lists the calls a program makes, as written", () => {
    expect(callsIn("q.push( 3 );\nq . pop();")).toEqual(["push(3)", "pop()"]);
    expect(callsIn("a[2] = 7;\na [ 2 ];\na[0]=-5;a.fill(1);")).toEqual([
      "[2] = 7",
      "[2]",
      "[0] = -5",
      "fill(1)",
    ]);
    expect(callsIn("s.push_back( ')' );s.push_back(' ');s[0] = ';';s[1]='\\'';")).toEqual([
      "push_back(')')",
      "push_back(' ')",
      "[0] = ';'",
      "[1] = '\\''",
    ]);
  });

  it("names each call with its object in a program on several objects", () => {
    expect(callsIn("s.push_back('!');\nsv [ 0 ];\ns[1]='.';sv.remove_prefix(2);", true)).toEqual([
      "s.push_back('!')",
      "sv[0]",
      "s[1] = '.'",
      "sv.remove_prefix(2)",
    ]);
  });

  it("finds the statement whose work includes an event", () => {
    expect(statementOf(events, 0)).toBeUndefined();
    expect(statementOf(events, 2)).toBe(events[1]);
    expect(statementOf(events, 4)).toBe(events[3]);
  });

  it("splits a trace into the constructor and one operation per statement", () => {
    expect(operationsFrom("q")(events)).toEqual([
      { name: "q", first: 1, last: 1 },
      { name: "push(3)", first: 2, last: 3 },
      { name: "pop()", first: 4, last: 5 },
    ]);
  });

  it("names a subscript by its index, and by the value it assigns", () => {
    const indexed = [
      event("call", { function: "array" }),
      event("call", { function: "operator[]", argument: 2, value: 7, statement: 0 }),
      event("write", { index: 2, value: 7 }),
      event("call", { function: "operator[]", argument: 2, statement: 1 }),
      event("visit", { index: 2, value: 7 }),
    ];
    expect(operationsFrom("a")(indexed).map((o) => o.name)).toEqual(["a", "[2] = 7", "[2]"]);
  });

  it("names a char argument or value as written", () => {
    const chars = [
      event("call", { function: "string" }),
      event("call", { function: "push_back", argument: "'h'", statement: 0 }),
      event("call", { function: "operator[]", argument: 0, value: "' '", statement: 1 }),
    ];
    expect(operationsFrom("s")(chars).map((o) => o.name)).toEqual([
      "s",
      "push_back('h')",
      "[0] = ' '",
    ]);
  });

  it("names the constructors and each statement's object on several objects", () => {
    const both = [
      event("call", { function: "string" }),
      event("call", { function: "string_view" }),
      event("call", { function: "remove_prefix", object: "sv", argument: 2, statement: 0 }),
      event("call", {
        function: "operator[]",
        object: "s",
        argument: 0,
        value: "'J'",
        statement: 1,
      }),
    ];
    expect(operationsFrom(["s", "sv"])(both).map((o) => o.name)).toEqual([
      "s",
      "sv",
      "sv.remove_prefix(2)",
      "s[0] = 'J'",
    ]);
  });

  it("writes calls as a program, one statement per line", () => {
    expect(programOn("q")("push(3) pop()")).toBe("q.push(3);\nq.pop();");
    expect(programOn("a")("[2]=7 [2] fill(0)")).toBe("a[2] = 7;\na[2];\na.fill(0);");
    expect(programOn("s")("push_back(' ') [0]='=' pop_back()")).toBe(
      "s.push_back(' ');\ns[0] = '=';\ns.pop_back();",
    );
    expect(programOn()("sv.remove_prefix(2) s[0]='=' sv[1]")).toBe(
      "sv.remove_prefix(2);\ns[0] = '=';\nsv[1];",
    );
  });
});
