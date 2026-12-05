/**
 * What a shape's colour says about it in the current step (blueprint, visual rule 1). Colour
 * means state only; `error` is the only red and marks a broken invariant or a failed operation.
 */
export type Role = "neutral" | "active" | "changed" | "done" | "error";

export const roles: readonly Role[] = ["neutral", "active", "changed", "done", "error"];

/** Colours of one role in one theme, as hex sRGB. */
export interface Swatch {
  readonly fill: string;
  readonly stroke: string;
  readonly text: string;
}

/** A role in both themes, plus its outline width, which is the same in both. */
export interface RoleStyle {
  readonly light: Swatch;
  readonly dark: Swatch;
  readonly strokeWidth: number;
}

/**
 * The colour key. Fills differ in lightness and roles of similar lightness differ in outline
 * width, so every pair stays apart in greyscale and for colour-blind readers; the tests check
 * both, and that text on every fill meets WCAG AA contrast.
 */
export const palette: Readonly<Record<Role, RoleStyle>> = {
  neutral: {
    light: { fill: "#ffffff", stroke: "#8a8a8a", text: "#1a1a1a" },
    dark: { fill: "#1c1c1c", stroke: "#7a7a7a", text: "#e6e6e6" },
    strokeWidth: 1,
  },
  active: {
    light: { fill: "#cfe0fc", stroke: "#2160c4", text: "#1a1a1a" },
    dark: { fill: "#22406e", stroke: "#7aa7f0", text: "#e6e6e6" },
    strokeWidth: 2,
  },
  changed: {
    light: { fill: "#a85a0c", stroke: "#5c3000", text: "#ffffff" },
    dark: { fill: "#f0a54a", stroke: "#ffd08a", text: "#1a1a1a" },
    strokeWidth: 2,
  },
  done: {
    light: { fill: "#8cbf95", stroke: "#2f6b3a", text: "#1a1a1a" },
    dark: { fill: "#376b43", stroke: "#8cd39a", text: "#e6e6e6" },
    strokeWidth: 1,
  },
  error: {
    light: { fill: "#fbd5d2", stroke: "#c42b1c", text: "#1a1a1a" },
    dark: { fill: "#6e2420", stroke: "#ff6b60", text: "#e6e6e6" },
    strokeWidth: 3,
  },
};

/**
 * CSS values for a role that follow the page theme through `light-dark()`, so components read
 * colours from this one table instead of repeating them in stylesheets.
 */
export function roleCss(role: Role): {
  fill: string;
  stroke: string;
  text: string;
  strokeWidth: number;
} {
  const { light, dark, strokeWidth } = palette[role];
  const pick = (k: keyof Swatch) => `light-dark(${light[k]}, ${dark[k]})`;
  return { fill: pick("fill"), stroke: pick("stroke"), text: pick("text"), strokeWidth };
}

/**
 * Greys for everything that is not a state: names, indices, region outlines and invariant
 * shading. They match the interface greys in site/src/styles/global.css.
 */
export const ink = {
  text: "light-dark(#1a1a1a, #e6e6e6)",
  muted: "light-dark(#5c5c5c, #a3a3a3)",
  shade: "light-dark(#e8e8e8, #2c2c2c)",
} as const;
