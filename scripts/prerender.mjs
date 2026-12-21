import { readFile, writeFile } from 'node:fs/promises';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { build } from 'vite';

// Compile the same JSX for Node, outside the directory published to Pages.
await build({
  build: { ssr: 'src/App.jsx', outDir: 'dist/server', copyPublicDir: false },
});
const { App } = await import('../dist/server/App.js');
const file = 'dist/client/index.html';
const html = await readFile(file, 'utf8');
const root = '<div id="root"></div>';
if (!html.includes(root)) throw new Error('Missing app root in built HTML');
const markup = renderToString(h(App));
await writeFile(file, html.replace(root, () => `<div id="root">${markup}</div>`));
