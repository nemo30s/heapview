import { describe, expect, it } from "vitest";
import { palette, roleCss, roles, type Swatch, shadowCss } from "./roles";

// WCAG 2.2 relative luminance and contrast ratio: https://www.w3.org/TR/WCAG22/#dfn-relative-luminance
function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
    const v = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
}

const themes = ["light", "dark"] as const;

describe("palette", () => {
  it.each(themes)("keeps text on every %s fill at WCAG AA contrast", (theme) => {
    for (const role of roles) {
      const { fill, text }: Swatch = palette[role][theme];
      expect(contrast(fill, text), role).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(themes)("tells every pair of %s roles apart by lightness or outline", (theme) => {
    for (const a of roles) {
      for (const b of roles) {
        if (a >= b) continue;
        const apartInLightness = contrast(palette[a][theme].fill, palette[b][theme].fill) >= 1.5;
        const apartInOutline = palette[a].strokeWidth !== palette[b].strokeWidth;
        expect(apartInLightness || apartInOutline, `${a} vs ${b}`).toBe(true);
      }
    }
  });

  it("writes CSS that follows the page theme", () => {
    expect(roleCss("active")).toEqual({
      fill: "light-dark(#e3e9f7, #1c2747)",
      stroke: "light-dark(#2e4c9e, #7e9bea)",
      text: "light-dark(#213a7d, #c5d2fa)",
      strokeWidth: 2,
    });
  });

  it("tints a shadow with its role's outline, and leaves a neutral one plain", () => {
    expect(shadowCss("changed")).toBe(
      "light-dark(color-mix(in srgb, #d2582a 40%, transparent), color-mix(in srgb, #f08a55 40%, transparent))",
    );
    expect(shadowCss("neutral")).toBe("light-dark(#cfc4ae, #423a2f)");
  });
});
