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
    light: { fill: "#fbf8f1", stroke: "#5a5347", text: "#1e1b16" },
    dark: { fill: "#1d1914", stroke: "#b4aa98", text: "#efe8da" },
    strokeWidth: 1,
  },
  active: {
    light: { fill: "#e3e9f7", stroke: "#2e4c9e", text: "#213a7d" },
    dark: { fill: "#1c2747", stroke: "#7e9bea", text: "#c5d2fa" },
    strokeWidth: 2,
  },
  changed: {
    light: { fill: "#f3ad7f", stroke: "#d2582a", text: "#833011" },
    dark: { fill: "#6a3921", stroke: "#f08a55", text: "#ffc4a3" },
    strokeWidth: 2,
  },
  done: {
    light: { fill: "#b6d29d", stroke: "#4d7b36", text: "#335424" },
    dark: { fill: "#2b4221", stroke: "#8dbf6e", text: "#c9e8b5" },
    strokeWidth: 1,
  },
  error: {
    light: { fill: "#f7d9d6", stroke: "#b3261e", text: "#7a1712" },
    dark: { fill: "#3d1414", stroke: "#ff6b60", text: "#ffc9c4" },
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
 * The printed shadow under a separate allocation: the role's outline at 40 % on the paper, or the
 * plain line colour for a neutral one, so a shadow repeats the state rather than adding a colour.
 */
export function shadowCss(role: Role): string {
  if (role === "neutral") return "light-dark(#cfc4ae, #423a2f)";
  const { light, dark } = palette[role];
  const fade = (c: string) => `color-mix(in srgb, ${c} 40%, transparent)`;
  return `light-dark(${fade(light.stroke)}, ${fade(dark.stroke)})`;
}

/**
 * Greys for everything that is not a state: names, indices, region outlines and invariant
 * shading. They match --ink, --ink-2, --sunk, --line and --surface in site/src/styles/global.css.
 */
export const ink = {
  text: "light-dark(#1e1b16, #efe8da)",
  muted: "light-dark(#5a5347, #b4aa98)",
  shade: "light-dark(#ede6d8, #241f19)",
  /** The dot grid behind every picture. */
  grid: "light-dark(#e2d9c8, #2e2820)",
  /** The card a tip is printed on: the page's surface colour. */
  paper: "light-dark(#fbf8f1, #1d1914)",
} as const;
