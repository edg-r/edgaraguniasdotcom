import { readFile, writeFile } from 'node:fs/promises';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { build, transformWithEsbuild } from 'vite';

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

// The application waits for the hero photograph, so boot.js takes its script tag's place.
const tag = html.match(/\s*<script type="module"[^>]* src="([^"]+)"><\/script>/);
if (!tag) throw new Error('Missing application script in built HTML');
const source = (await readFile(new URL('./boot.js', import.meta.url), 'utf8')).replace("'ENTRY'", JSON.stringify(tag[1]));
const { code } = await transformWithEsbuild(source, 'boot.js', { minify: true, target: 'es2020' });
await writeFile(file, html
  .replace(tag[0], '')
  .replace(root, () => `<div id="root">${markup}</div>\n    <script>${code.trim()}</script>`));
