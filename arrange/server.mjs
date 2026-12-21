// Arrange mode: `npm run arrange`. A small server for this Mac only. It builds
// the arrange page into a temporary folder and serves that, the gallery pictures
// and the few requests below. Nothing here is part of the published site;
// `npm run build` never reads this folder.
import { execFile } from 'node:child_process';
import { createReadStream, realpathSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { openPhotos, problem } from './photos.mjs';

const HOST = '127.0.0.1';
const PORT = 4747;
const API = '/arrange/api/';
const MAX_JSON = 256 * 1024;
const MAX_PHOTO = 100 * 1024 * 1024;

const root = realpathSync(fileURLToPath(new URL('..', import.meta.url)));
const pageAt = (port) => `http://${HOST}:${port}/arrange/`;
const show = (url) => {
  console.log(`\n  Arrange mode is open at ${url}\n  Close this window when you are done.\n`);
  if (!process.env.ARRANGE_NO_OPEN) execFile('/usr/bin/open', [url], () => {});
};

// Opened twice, the second one only shows the page of the first.
const probe = async (port) => {
  try {
    const answer = await fetch(`http://${HOST}:${port}${API}hello`, { signal: AbortSignal.timeout(1500) });
    return (await answer.json()).root === root ? 'ours' : 'taken';
  } catch (error) {
    return error.cause?.code === 'ECONNREFUSED' ? 'free' : 'taken';
  }
};
let port = PORT;
for (; port < PORT + 10; port += 1) {
  const found = await probe(port);
  if (found === 'ours') {
    show(pageAt(port));
    process.exit(0);
  }
  if (found === 'free') break;
}

const photos = openPhotos(root);
const own = `${HOST}:${port}`;

const readBody = (request, limit) => new Promise((resolve, reject) => {
  const tooBig = () => reject(problem('That file is too big. The most is 100 MB.', 413));
  if (Number(request.headers['content-length']) > limit) {
    tooBig();
    return;
  }
  const parts = [];
  let size = 0;
  request.on('data', (part) => {
    size += part.length;
    if (size > limit) {
      request.pause();
      tooBig();
    } else parts.push(part);
  });
  request.on('end', () => resolve(Buffer.concat(parts)));
  request.on('error', reject);
});
const readJson = async (request) => {
  if (!/^application\/json\b/.test(request.headers['content-type'] ?? '')) throw problem('Expected JSON.', 415);
  const body = await readBody(request, MAX_JSON);
  try {
    const value = JSON.parse(body);
    if (value && typeof value === 'object') return value;
  } catch { /* answered below */ }
  throw problem('That was not valid JSON.');
};

// Only this server's own page may talk to it: not another site open in the
// browser, and not a site whose name was pointed at this Mac.
const allowed = (request) => {
  const { host, origin, 'sec-fetch-site': site } = request.headers;
  if (host !== own) return false;
  if (origin !== undefined && origin !== `http://${own}`) return false;
  if (site !== undefined && site !== 'same-origin' && !(site === 'none' && request.method === 'GET')) return false;
  if (request.method === 'GET' || request.method === 'HEAD') return true;
  return request.method === 'POST' && origin !== undefined && request.headers['x-arrange'] === '1';
};

const answer = (response, status, value) => {
  response.statusCode = status;
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.end(JSON.stringify(value));
};
const sendFile = (response, path, type) => {
  response.setHeader('Content-Type', type);
  createReadStream(path).on('error', () => {
    if (!response.headersSent) response.statusCode = 404;
    response.end();
  }).pipe(response);
};

const routes = {
  'GET hello': () => ({ root }),
  'GET state': () => photos.state(),
  'GET previous': async () => ({ layout: await photos.previous() }),
  'POST offer': async (request) => photos.add({ gallery: String((await readJson(request)).id) }),
  'POST photo': async (request) => {
    if (request.headers['content-type'] !== 'application/octet-stream') throw problem('Expected a photo.', 415);
    let name = 'photo';
    try {
      name = decodeURIComponent(request.headers['x-file-name'] ?? 'photo').slice(0, 200);
    } catch { /* keep the plain name */ }
    return photos.add({ name, bytes: await readBody(request, MAX_PHOTO) });
  },
  'POST turn': async (request) => photos.turn((await readJson(request)).id),
  'POST save': async (request) => {
    const { layout, base } = await readJson(request);
    return photos.save(layout, base);
  },
};

const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };

const handle = async (request, response) => {
  response.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  response.setHeader('X-Frame-Options', 'SAMEORIGIN');
  if (!allowed(request)) {
    answer(response, 403, { error: 'Not allowed.' });
    return;
  }
  const url = new URL(request.url, `http://${own}`);
  if (url.pathname === '/') {
    response.statusCode = 302;
    response.setHeader('Location', '/arrange/');
    response.end();
    return;
  }
  if (url.pathname.startsWith('/images/gallery/')) {
    response.setHeader('Cache-Control', 'no-cache');
    const path = photos.picture(url.pathname.slice('/images/gallery/'.length));
    if (path) sendFile(response, path, 'image/webp');
    else answer(response, 404, { error: 'Not found.' });
    return;
  }
  if (!url.pathname.startsWith(API)) {
    const path = pages.get(url.pathname);
    response.setHeader('Cache-Control', 'no-cache');
    if (path) sendFile(response, path, types[extname(path)] ?? 'application/octet-stream');
    else answer(response, 404, { error: 'Not found.' });
    return;
  }
  response.setHeader('Cache-Control', 'no-store');
  const name = url.pathname.slice(API.length);
  try {
    if (request.method === 'GET' && name === 'peek') {
      sendFile(response, await photos.peek(url.searchParams.get('id')), 'image/png');
      return;
    }
    const route = routes[`${request.method} ${name}`];
    if (!route) throw problem('Not found.', 404);
    answer(response, 200, await route(request));
  } catch (error) {
    if (!error.status) console.error(error);
    if (error.status === 413) response.setHeader('Connection', 'close');
    answer(response, error.status ?? 500, { error: error.status ? error.message : 'Something went wrong. Nothing was saved.', version: error.version });
  }
};

// Every file of the built page, by address. Nothing else on disk can be asked for.
const pages = new Map();
const buildPage = async () => {
  const outDir = join(photos.temp, 'page');
  await build({
    configFile: false,
    root,
    logLevel: 'error',
    publicDir: false,
    esbuild: { jsx: 'automatic', jsxImportSource: 'preact' },
    build: {
      outDir,
      emptyOutDir: false,
      minify: false,
      modulePreload: { polyfill: false },
      rollupOptions: { input: [join(root, 'arrange/index.html'), join(root, 'arrange/stage.html')] },
    },
  });
  for (const entry of await readdir(outDir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    pages.set(path.slice(outDir.length), path);
  }
  pages.set('/arrange/', pages.get('/arrange/index.html'));
};

const server = createServer((request, response) => {
  handle(request, response).catch((error) => {
    console.error(error);
    if (!response.headersSent) response.statusCode = 500;
    response.end();
  });
});

let closing = false;
const stop = () => {
  if (closing) return;
  closing = true;
  photos.close();
  setTimeout(() => process.exit(0), 1500).unref();
  server.close(() => process.exit(0));
  server.closeAllConnections();
};
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, stop);

try {
  await buildPage();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, HOST, resolve);
  });
} catch (error) {
  photos.close();
  throw error;
}
show(pageAt(port));
