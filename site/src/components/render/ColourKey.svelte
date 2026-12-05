<script lang="ts">
import { type Role, roleCss, roles } from "@heapview/render";

const meaning: Record<Role, string> = {
  neutral: "untouched",
  active: "touched this step",
  changed: "written this step",
  done: "final",
  error: "error",
};
</script>

<!-- The one legend a visual has (blueprint, visual rule 9). -->
<ul class="key" aria-label="Colour key">
  {#each roles as role (role)}
    {@const css = roleCss(role)}
    <li>
      <svg width="14" height="14" aria-hidden="true">
        <rect
          x="1"
          y="1"
          width="12"
          height="12"
          style:fill={css.fill}
          style:stroke={css.stroke}
          stroke-width={Math.min(css.strokeWidth, 2)}
        />
      </svg>
      {meaning[role]}
    </li>
  {/each}
</ul>

<style>
  .key {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 1rem;
    margin: 0.5rem 0;
    padding: 0;
    list-style: none;
    font-size: 0.85rem;
  }

  li {
    display: flex;
    align-items: center;
    gap: 0.35rem;
  }
</style>
