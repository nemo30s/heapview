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

  it("writes calls as a program, one statement per line", () => {
    expect(programOn("q")("push(3) pop()")).toBe("q.push(3);\nq.pop();");
  });
});
