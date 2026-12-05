<script lang="ts">
import type { CostTable } from "@heapview/content/types";

interface Props {
  table: CostTable;
  /** What the table counts, for screen readers and as its visible caption. */
  title: string;
}

const { table, title }: Props = $props();

const totals = $derived(
  table.columns.map((_, c) => table.rows.reduce((sum, r) => sum + (r.counts[c] ?? 0), 0)),
);
</script>

<!-- The Cost view: work per operation so far, the current operation marked. -->
<div class="scroll">
  <table>
    <caption class="muted">{title}</caption>
    <thead>
      <tr>
        <th scope="col">operation</th>
        {#each table.columns as column (column)}<th scope="col" class="num">{column}</th>{/each}
      </tr>
    </thead>
    <tbody>
      {#each table.rows as row, i (i)}
        <tr aria-current={i === table.current ? "step" : undefined}>
          <th scope="row" class="mono">{row.operation}</th>
          {#each row.counts as count, c (c)}<td class="num mono">{count}</td>{/each}
        </tr>
      {/each}
    </tbody>
    <tfoot>
      <tr>
        <th scope="row">total</th>
        {#each totals as total, c (c)}<td class="num mono">{total}</td>{/each}
      </tr>
    </tfoot>
  </table>
</div>

<style>
  .scroll {
    overflow-x: auto;
  }

  table {
    border-collapse: collapse;
    width: 100%;
    font-size: 0.875rem;
  }

  caption {
    text-align: start;
    padding-bottom: 0.5rem;
  }

  th,
  td {
    padding: 0.25rem 0.5rem;
    border-bottom: 1px solid var(--border);
    text-align: start;
  }

  .num {
    text-align: end;
  }

  tr[aria-current="step"] {
    background: var(--bg-subtle);
    font-weight: 600;
  }

  tfoot th,
  tfoot td {
    border-bottom: none;
    border-top: 2px solid var(--border);
  }
</style>
