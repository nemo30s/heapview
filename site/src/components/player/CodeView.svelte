<script lang="ts">
import { cpp } from "@codemirror/lang-cpp";
import { EditorState, StateEffect, StateField } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, lineNumbers } from "@codemirror/view";
import { onMount } from "svelte";
import { codeStyle } from "./code-style";

interface Props {
  /** The source file's text. */
  source: string;
  /** Its repository path, which names the code for screen readers. */
  file: string;
  /** The line to highlight, counted from 1, or none. */
  line?: number | undefined;
}

let { source, file, line }: Props = $props();
let host: HTMLDivElement;
let view = $state<EditorView>();

const setLine = StateEffect.define<number | undefined>();
const current = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(decorations, transaction) {
    for (const effect of transaction.effects) {
      if (effect.is(setLine)) {
        const n = effect.value;
        if (n === undefined || n > transaction.state.doc.lines) return Decoration.none;
        const at = transaction.state.doc.line(n).from;
        return Decoration.set([Decoration.line({ class: "hv-current" }).range(at)]);
      }
    }
    return decorations;
  },
  provide: (field) => EditorView.decorations.from(field),
});

onMount(() => {
  host.replaceChildren();
  view = new EditorView({
    parent: host,
    state: EditorState.create({
      doc: source,
      extensions: [
        EditorState.readOnly.of(true),
        EditorView.editable.of(false),
        // Read-only content is not focusable by default; keyboard readers need it to scroll the pane.
        EditorView.contentAttributes.of({ "aria-label": `Source of ${file}`, tabindex: "0" }),
        lineNumbers(),
        cpp(),
        codeStyle,
        current,
      ],
    }),
  });
  return () => view?.destroy();
});

$effect(() => {
  if (view === undefined) return;
  view.dispatch({ effects: setLine.of(line) });
  if (line === undefined || line > view.state.doc.lines) return;
  // Centre the line by scrolling the code pane only; EditorView.scrollIntoView would also scroll
  // the page, which jumps on every step.
  const block = view.lineBlockAt(view.state.doc.line(line).from);
  const scroller = view.scrollDOM;
  scroller.scrollTop = block.top - (scroller.clientHeight - block.height) / 2;
});
</script>

<!-- Without JavaScript the code still shows, unhighlighted. -->
<div class="code" bind:this={host}><pre>{source}</pre></div>

<style>
  .code {
    border: 1px solid var(--line);
    border-radius: var(--r-sm);
  }

  .code :global(.cm-editor) {
    max-height: 28rem;
  }

  pre {
    max-height: 28rem;
    overflow: auto;
    margin: 0;
    padding: 0.25rem 0.5rem;
    font: 13px / 1.5 var(--font-mono);
  }
</style>
