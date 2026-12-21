import { readFileSync } from "node:fs";
import { defineConfig } from "vite";

// Follow the map's versioned URLs without maintaining a second cache manifest.
const japan = readFileSync(new URL("./public/japan-us-investment-map/index.html", import.meta.url), "utf8");
const japanAssets = Array.from(
  japan.matchAll(/<(?:script defer src|link rel="stylesheet" href)="([^"]+)"/g),
  match => match[1],
);

export default defineConfig({
  define: { __JAPAN_ASSETS__: JSON.stringify(japanAssets) },
  esbuild: { jsx: "automatic", jsxImportSource: "preact" },
  // The single page has just 5 KB of compressed styles. Ship them with
  // the document so first paint doesn't wait for a stylesheet round trip.
  plugins: [{
    name: "inline-page-css",
    apply: "build",
    transformIndexHtml(html, { bundle }) {
      return html.replace(/<link rel="stylesheet"[^>]*href="\/([^"]+\.css)"[^>]*>/g,
        (tag, path) => bundle[path] ? `<style>${bundle[path].source}</style>` : tag);
    },
  }],
  build: {
    outDir: "dist/client",
    modulePreload: { polyfill: false },
  },
  server: {
    host: "0.0.0.0",
    allowedHosts: ["terminal.local"],
    warmup: {
      clientFiles: ["./src/main.jsx"],
    },
  },
});
