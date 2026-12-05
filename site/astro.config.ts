import svelte from "@astrojs/svelte";
import { defineConfig, fontProviders } from "astro/config";

const fonts = "./src/fonts";

// GitHub Pages serves the project under /heapview/ and each page as a directory index.
// Fonts are self-hosted so the site makes no third-party requests (blueprint, Look and feel).
export default defineConfig({
  site: "https://nemo30s.github.io",
  base: "/heapview",
  trailingSlash: "always",
  integrations: [svelte()],
  fonts: [
    {
      provider: fontProviders.local(),
      name: "Newsreader",
      cssVariable: "--font-display",
      fallbacks: ["serif"],
      options: {
        variants: [
          {
            src: [`${fonts}/newsreader/newsreader-latin-wght-normal.woff2`],
            weight: "200 800",
            style: "normal",
          },
          {
            src: [`${fonts}/newsreader/newsreader-latin-wght-italic.woff2`],
            weight: "200 800",
            style: "italic",
          },
        ],
      },
    },
    {
      provider: fontProviders.local(),
      name: "Schibsted Grotesk",
      cssVariable: "--font-sans",
      fallbacks: ["sans-serif"],
      options: {
        variants: [
          {
            src: [`${fonts}/schibsted-grotesk/schibsted-grotesk-latin-wght-normal.woff2`],
            weight: "400 900",
            style: "normal",
          },
        ],
      },
    },
    {
      provider: fontProviders.local(),
      name: "IBM Plex Mono",
      cssVariable: "--font-mono",
      fallbacks: ["monospace"],
      options: {
        variants: [
          {
            src: [`${fonts}/ibm-plex-mono/ibm-plex-mono-latin-400-normal.woff2`],
            weight: 400,
            style: "normal",
          },
          {
            src: [`${fonts}/ibm-plex-mono/ibm-plex-mono-latin-500-normal.woff2`],
            weight: 500,
            style: "normal",
          },
        ],
      },
    },
  ],
});
