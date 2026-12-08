import { describe, expect, it } from "vitest";
import { savedSound, sounds, tone } from "./sound";

describe("sound", () => {
  it("is off unless the reader turned it on", () => {
    expect(savedSound(null)).toBe(false);
    expect(savedSound("off")).toBe(false);
    expect(savedSound("yes")).toBe(false);
    expect(savedSound("on")).toBe(true);
  });

  it("gives each kind of data step a note and keeps call frames silent", () => {
    expect(tone("hash")?.frequency).toBe(329.63);
    expect(tone("alloc")?.frequency).toBeLessThan(tone("push")?.frequency ?? 0);
    expect(tone("call")).toBeUndefined();
    expect(tone("return")).toBeUndefined();
  });

  it("sounds only on a single step forward", () => {
    expect(sounds(3, 4)).toBe(true);
    expect(sounds(4, 3)).toBe(false);
    expect(sounds(0, 12)).toBe(false);
    expect(sounds(5, 5)).toBe(false);
  });
});
