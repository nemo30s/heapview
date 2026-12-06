/** A run of text and how it is marked. */
export interface Span {
  readonly text: string;
  readonly kind: "plain" | "bold" | "code";
}

/** Splits short content text on its two marks, `**bold**` and `backticks` for code. */
export function inlineSpans(text: string): Span[] {
  return text
    .split(/(\*\*[^*]+\*\*|`[^`]+`)/)
    .filter((part) => part !== "")
    .map((part) =>
      part.startsWith("**")
        ? { text: part.slice(2, -2), kind: "bold" }
        : part.startsWith("`")
          ? { text: part.slice(1, -1), kind: "code" }
          : { text: part, kind: "plain" },
    );
}
