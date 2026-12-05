/** A theme the reader picked with the toggle. Without one the page follows the operating system. */
export type Theme = "light" | "dark";

/** localStorage key of the reader's choice; the inline script in Base.astro reads the same key. */
export const themeKey = "heapview-theme";

/** The saved choice, or undefined when there is none or it is not a theme. */
export function savedTheme(value: string | null): Theme | undefined {
  return value === "light" || value === "dark" ? value : undefined;
}

/** The theme on screen: the saved choice wins over the operating system. */
export function currentTheme(saved: Theme | undefined, systemDark: boolean): Theme {
  return saved ?? (systemDark ? "dark" : "light");
}

/** The theme a press of the toggle switches to. */
export function toggled(theme: Theme): Theme {
  return theme === "dark" ? "light" : "dark";
}
