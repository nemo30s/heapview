import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { EditorView } from "@codemirror/view";
import { roleCss } from "@heapview/render";
import { tags } from "@lezer/highlight";

const active = roleCss("active");
const error = roleCss("error");

/**
 * How code looks in the player, read-only or editable. Near-monochrome, like the rest of the
 * interface: the only colours are the running code and an error.
 */
export const codeStyle = [
  syntaxHighlighting(
    HighlightStyle.define([
      { tag: [tags.keyword, tags.controlKeyword, tags.modifier], fontWeight: "600" },
      { tag: tags.comment, color: "var(--ink-2)", fontStyle: "italic" },
    ]),
  ),
  EditorView.theme({
    "&": { fontSize: "13px", backgroundColor: "transparent", color: "var(--ink)" },
    ".cm-scroller": { fontFamily: "var(--font-mono)", lineHeight: "1.5" },
    ".cm-gutters": { backgroundColor: "transparent", color: "var(--ink-2)", border: "none" },
    ".hv-current": { backgroundColor: active.fill, boxShadow: `inset 3px 0 ${active.stroke}` },
    ".hv-error": { textDecoration: `underline wavy ${error.stroke}`, textUnderlineOffset: "3px" },
  }),
];
