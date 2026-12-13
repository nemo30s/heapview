<script lang="ts">
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { cpp } from "@codemirror/lang-cpp";
import { EditorState, StateEffect, StateField } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, keymap, lineNumbers } from "@codemirror/view";
import { onMount } from "svelte";
import type { TextSpan } from "../../lib/heapview";
import { codeStyle } from "./code-style";

interface Props {
  /** The line that declares the object, such as `std::vector<int> v;`: line 1, not editable. */
  declaration: string;
  /** The statements the run ran, as the reader wrote them. */
  text: string;
  /**
   * The statements in the editor, when they are not the ones that ran: a preset that did not run
   * puts its text here, so the error is underlined in it. Edits keep it in step through `onedit`.
   */
  input?: string | undefined;
  /** What runs at this step: a span of `text`, the declaration, or nothing. */
  running: TextSpan | "declaration" | undefined;
  /** Why the last Run failed, and where in the edited text, if it did. */
  error?: { readonly message: string; readonly at?: TextSpan | undefined } | undefined;
  /** Called with the text after every edit. */
  onedit: (text: string) => void;
  /** Called with the text when the reader presses Ctrl or Cmd + Enter. */
  onrun: (text: string) => void;
}

const { declaration, text, input, running, error, onedit, onrun }: Props = $props();
const uid = $props.id();
let host: HTMLDivElement;
let view = $state<EditorView>();
let edited = $state("");

interface Marks {
  readonly running: TextSpan | undefined;
  readonly error: TextSpan | undefined;
}
const setMarks = StateEffect.define<Marks>();
// A zero-width span, such as a missing ;, still gets one character to underline.
function widen(span: TextSpan, length: number): TextSpan | undefined {
  if (length === 0) return undefined;
  const from = Math.min(span.from, length - 1);
  return { from, to: Math.min(Math.max(span.to, from + 1), length) };
}
// The declaration is line 1 of the document and cannot be edited; spans in the statements start
// after it and its line break.
const offset = $derived(declaration.length + 1);
const shift = (span: TextSpan | undefined, by: number) =>
  span === undefined ? undefined : { from: span.from + by, to: span.to + by };

const marks = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(decorations, transaction) {
    let next = decorations.map(transaction.changes);
    for (const effect of transaction.effects) {
      if (!effect.is(setMarks)) continue;
      const length = transaction.state.doc.length;
      const ranges = [];
      if (effect.value.running !== undefined) {
        const span = widen(effect.value.running, length);
        if (span) ranges.push(Decoration.mark({ class: "hv-current" }).range(span.from, span.to));
      }
      if (effect.value.error !== undefined) {
        const span = widen(effect.value.error, length);
        if (span) ranges.push(Decoration.mark({ class: "hv-error" }).range(span.from, span.to));
      }
      next = Decoration.set(ranges, true);
    }
    return next;
  },
  provide: (field) => EditorView.decorations.from(field),
});

onMount(() => {
  host.replaceChildren();
  edited = text;
  const start = offset;
  const statements = (v: EditorView) => v.state.doc.sliceString(start);
  view = new EditorView({
    parent: host,
    state: EditorState.create({
      doc: `${declaration}\n${text}`,
      extensions: [
        EditorState.changeFilter.of(() => [0, start]),
        history(),
        keymap.of([
          {
            key: "Mod-Enter",
            run: (v) => {
              onrun(statements(v));
              return true;
            },
          },
          ...defaultKeymap,
          ...historyKeymap,
        ]),
        EditorView.contentAttributes.of({
          "aria-label": "Your program",
          "aria-describedby": `${uid}-help`,
        }),
        lineNumbers(),
        cpp(),
        codeStyle,
        marks,
        EditorView.updateListener.of((update) => {
          if (!update.docChanged) return;
          edited = statements(update.view);
          // Text the parent put in already matches its input; only the reader's edits are reported.
          if (edited !== input) onedit(edited);
        }),
      ],
    }),
  });
  return () => view?.destroy();
});

// Text set from outside, such as a preset that did not run, replaces the statements; the reader's
// own edits already match it.
$effect(() => {
  if (view === undefined || input === undefined) return;
  const current = view.state.doc.sliceString(offset);
  if (current === input) return;
  view.dispatch({ changes: { from: offset, to: view.state.doc.length, insert: input } });
});

// The running call is marked only while the text is the text that ran; an edit hides it until
// the next Run, since the steps no longer match what is written.
const stale = $derived(edited !== text);
$effect(() => {
  view?.dispatch({
    effects: setMarks.of({
      running:
        stale || running === undefined
          ? undefined
          : running === "declaration"
            ? { from: 0, to: declaration.length }
            : shift(running, offset),
      error: shift(error?.at, offset),
    }),
  });
});
</script>

<!-- Without JavaScript the program still shows, as text. -->
<div class="program" bind:this={host}><pre>{declaration}
{text}</pre></div>
{#if error !== undefined}
  <p class="error" role="alert">{error.message}</p>
{/if}
<p class="note" id="{uid}-help">
  {stale ? "Edited: press Run, or Ctrl + Enter, to step through it." : "The highlighted code is the call running now."}
</p>

<style>
  .program {
    border: 1px solid var(--line);
    border-radius: var(--r-sm);
  }

  .program :global(.cm-editor) {
    max-height: 26rem;
  }

  .program :global(.cm-editor.cm-focused) {
    outline: 2px solid var(--focus);
    outline-offset: -2px;
  }

  pre {
    margin: 0;
    padding: 0.25rem 0.5rem;
    font: 13px / 1.5 var(--font-mono);
  }

  .error {
    margin: 10px 18px 0;
    font-size: 14px;
  }

  .note {
    margin: auto 18px 16px;
    padding-top: 12px;
    color: var(--ink-2);
    font-size: 12.5px;
  }
</style>
