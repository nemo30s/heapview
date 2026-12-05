import svelte from "@astrojs/svelte";
import { defineConfig } from "astro/config";

// GitHub Pages serves the project under /heapview/ and each page as a directory index.
export default defineConfig({
  site: "https://nemo30s.github.io",
  base: "/heapview",
  trailingSlash: "always",
  integrations: [svelte()],
});
