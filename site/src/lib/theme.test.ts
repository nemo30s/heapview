import { describe, expect, it } from "vitest";
import { currentTheme, savedTheme, toggled } from "./theme";

describe("theme", () => {
  it("accepts only a saved light or dark", () => {
    expect(savedTheme("dark")).toBe("dark");
    expect(savedTheme("light")).toBe("light");
    expect(savedTheme(null)).toBeUndefined();
    expect(savedTheme("sepia")).toBeUndefined();
  });

  it("follows the operating system until the reader picks a theme", () => {
    expect(currentTheme(undefined, true)).toBe("dark");
    expect(currentTheme(undefined, false)).toBe("light");
    expect(currentTheme("light", true)).toBe("light");
    expect(currentTheme("dark", false)).toBe("dark");
  });

  it("switches to the other theme", () => {
    expect(toggled("light")).toBe("dark");
    expect(toggled("dark")).toBe("light");
  });
});
