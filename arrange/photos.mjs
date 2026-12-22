// Everything arrange mode does on disk. It writes only here:
//   src/photo-layout.json      the arrangement
//   public/images/gallery/     pictures on the table, which the site publishes
//   photo-shelf/               pictures off the table, notes on them, and
//                              earlier arrangements; ignored by Git
// It reads originals from Edgar's Selection folder in iCloud, then from
// ~/Pictures/Wallpapers/Gallery and source-images/gallery/, and never changes them.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { copyFile, open, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { basename, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { cleanLayout, validId, writeLayout } from './layout-file.mjs';

const run = promisify(execFile);
const UPRIGHT = fileURLToPath(new URL('./upright.js', import.meta.url));

// Never offered: see "Gallery source photographs" in AGENTS.md. IMG_3327 is the
// hero, and Edgar took the other three off the site.
const EXCLUDED = ['img-0663', 'img-4465', 'img-3294', 'img-3327'];
// Stored sideways. Degrees clockwise, for a copy without an orientation tag.
const TURNS = { 'img-5182': 270 };
const PHOTO = /\.(jpe?g|png|heic|heif|webp)$/i;
const KEEP_EARLIER = 50;
// Long side of the picture used on the table. Some 60 of these have to fit in a
// phone's graphics memory; the 1800 pixel file is only loaded for a print in the hand.
const THUMB = 640;
const HAND = 1800;

export const problem = (message, status = 400) => Object.assign(new Error(message), { status });

const photoKind = (bytes) => {
  const text = (from, to) => bytes.toString('latin1', from, to);
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg';
  if (text(0, 8) === '\x89PNG\r\n\x1a\n') return 'png';
  if (text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP') return 'webp';
  if (text(4, 8) === 'ftyp' && /^(hei[cxms]|hev[cxms]|mif1|msf1)$/.test(text(8, 12))) return 'heic';
  return null;
};

// A camera's own file name is kept. Any other name could say something private,
// and it would show in the picture's address, so those get a plain one.
const idFor = (name, hash) => {
  const stem = basename(name, extname(name)).toLowerCase().replace(/[ _]+/g, '-');
  if (/^(img|dsc[fn]?|pxl|dji)-?\d{3,12}$/.test(stem)) return stem;
  // The iPhone's own long names: the first part is enough.
  const long = stem.match(/^([0-9a-f]{8})-[0-9a-f]{4}-[0-9a-f]{4}-/)?.[1];
  return `img-${long ?? (/^(\d{6,14}|[0-9a-f]{8})$/.test(stem) ? stem : hash.slice(0, 8))}`;
};

export function openPhotos(root) {
  const layoutFile = join(root, 'src/photo-layout.json');
  const table = join(root, 'public/images/gallery');
  const shelf = join(root, 'photo-shelf');
  const earlier = join(shelf, 'earlier');
  const notesFile = join(shelf, 'notes.json');
  // Best copies first: those in source-images/gallery were shrunk on the way here.
  const galleries = [
    join(homedir(), 'Library/Mobile Documents/com~apple~CloudDocs/Documents/000 Files/01 Projects/Selection'),
    join(homedir(), 'Pictures/Wallpapers/Gallery'),
    join(root, 'source-images/gallery'),
  ];
  const temp = mkdtempSync(join(tmpdir(), 'arrange-'));
  const sources = new Map(); // id -> upright PNG, for turning a photo just added
  const hashes = new Map();
  let nextTemp = 0;

  const files = (folder, id) => [join(folder, `${id}.webp`), join(folder, `${id}-thumb.webp`)];
  // The picture at its own full size. The table works without it, so an older
  // picture that has none can still be used.
  const fullFile = (folder, id) => join(folder, `${id}-full.webp`);
  const has = (folder, id) => files(folder, id).every(existsSync);
  const digest = (data) => createHash('sha256').update(data).digest('hex');

  // Written beside its place and then renamed, so a file is never half there.
  const writeWhole = async (path, text) => {
    const draft = `${path}.new`;
    const file = await open(draft, 'w');
    try {
      await file.writeFile(text);
      await file.sync();
    } finally {
      await file.close();
    }
    await rename(draft, path);
  };
  const copyWhole = async (from, to) => {
    await copyFile(from, `${to}.new`);
    await rename(`${to}.new`, to);
  };

  const readNotes = async () => {
    try {
      return JSON.parse(await readFile(notesFile, 'utf8'));
    } catch (error) {
      if (error.code === 'ENOENT') return {};
      throw problem('photo-shelf/notes.json cannot be read. Ask Claudia to look at it.', 500);
    }
  };
  const writeNotes = (notes) => writeWhole(notesFile, `${JSON.stringify(notes, null, 2)}\n`);

  const readLayout = async () => {
    const text = await readFile(layoutFile, 'utf8');
    return { text, layout: cleanLayout(JSON.parse(text)), version: digest(text).slice(0, 16) };
  };

  const originals = async () => {
    const lists = await Promise.all(galleries.map(async (folder) => (await readdir(folder).catch(() => []))
      .filter((name) => !name.startsWith('.') && PHOTO.test(name)).sort()
      .map((name) => ({ name, path: join(folder, name) }))));
    return lists.flat();
  };

  // What the tray may offer: the originals, one for each id.
  const galleryFiles = async () => {
    const found = new Map();
    for (const { name, path } of await originals()) {
      const id = idFor(name, await hashFile(path));
      if (!EXCLUDED.includes(id) && !found.has(id)) found.set(id, { id, name, path });
    }
    return [...found.values()];
  };

  const hashFile = async (path) => {
    const { mtimeMs, size } = await stat(path);
    const key = `${path}|${mtimeMs}|${size}`;
    if (!hashes.has(key)) hashes.set(key, digest(await readFile(path)));
    return hashes.get(key);
  };

  // The original with these contents, whatever it is called.
  const twin = async (hash) => {
    for (const { name, path } of await originals()) if ((await hashFile(path)) === hash) return name;
    return null;
  };

  const upright = async (from, longest = '') => {
    nextTemp += 1;
    const to = join(temp, `${nextTemp}.png`);
    try {
      const { stdout } = await run('/usr/bin/osascript', ['-l', 'JavaScript', UPRIGHT, from, to, String(longest)], { timeout: 60000 });
      return { path: to, ...JSON.parse(stdout) };
    } catch {
      throw problem('That file could not be read as a photo.');
    }
  };

  const turned = async ({ path, w, h }, degrees) => {
    if (!degrees) return { path, w, h };
    await run('/usr/bin/sips', ['-r', String(degrees), path], { timeout: 60000 });
    return degrees % 180 ? { path, w: h, h: w } : { path, w, h };
  };

  const straight = async (path, id, longest) => {
    const image = await upright(path, longest);
    return turned(image, image.tagged ? 0 : TURNS[id]);
  };

  // Makes the files of a picture on the table again from its original.
  const remake = async (id) => {
    const file = (await galleryFiles()).find((item) => item.id === id);
    if (!file) throw problem(`No original for ${id}.`, 404);
    const image = await straight(file.path, id);
    await encode(id, image, table);
    return { id, name: file.name, w: image.w, h: image.h };
  };

  // The same settings as every picture already on the site. cwebp copies no
  // metadata unless told to, so places, names and dates stay behind.
  const encode = async (id, { path, w, h }, folder = shelf) => {
    const portrait = h > w;
    const make = async (long, quality, ending) => {
      const resize = long >= Math.max(w, h) ? [] : ['-resize', ...(portrait ? ['0', String(long)] : [String(long), '0'])];
      const out = `${path}${ending}`;
      await run('cwebp', ['-quiet', '-metadata', 'none', '-sharp_yuv', '-m', '6', '-mt', '-q', String(quality), ...resize, path, '-o', out], { timeout: 180000 })
        .catch((error) => {
          throw problem(error.code === 'ENOENT'
            ? 'The picture converter (cwebp) is missing. Ask Claudia to install it.'
            : 'That photo could not be converted.', 500);
        });
      await copyWhole(out, join(folder, `${id}${ending}`));
      await rm(out);
    };
    await Promise.all([make(HAND, 80, '.webp'), make(THUMB, 76, '-thumb.webp'), make(Infinity, 93, '-full.webp')]);
    sources.set(id, { path, w, h });
    return { portrait, small: Math.max(w, h) < 1200, trimmed: Math.abs(Math.max(w, h) / Math.min(w, h) - 1.5) > 0.12 };
  };

  // Give { gallery: id } for one of the offered photos, or { name, bytes }.
  const add = async ({ gallery: offered, name, bytes }) => {
    let path;
    if (offered !== undefined) {
      const file = (await galleryFiles()).find((item) => item.id === offered);
      if (!file) throw problem('That photo is not in the gallery folder.', 404);
      ({ name, path } = file);
      bytes = await readFile(path);
    }
    if (!photoKind(bytes)) throw problem('Only JPEG, PNG, HEIC and WebP photos can be added.', 415);
    const hash = digest(bytes);
    if (offered === undefined) name = (await twin(hash)) ?? name;

    const notes = await readNotes();
    const { layout } = await readLayout();
    let id = Object.keys(notes).find((key) => notes[key].hash === hash) ?? idFor(name, hash);
    if (EXCLUDED.includes(id)) {
      throw problem(`${basename(name)} is on the list of photos kept off the table. Ask Claudia if you want that changed.`, 409);
    }
    if (!notes[id]?.hash || notes[id].hash !== hash) {
      // Two cameras can use one name for two photos.
      const inGallery = (await galleryFiles()).find((file) => file.id === id);
      const taken = layout.prints.some((print) => print.id === id) || notes[id];
      const same = inGallery ? (await hashFile(inGallery.path)) === hash : !taken;
      if (!same && (taken || inGallery)) id = `${id}-${hash.slice(0, 6)}`;
    }
    const known = layout.prints.find((print) => print.id === id) ?? notes[id];
    if (known?.alt !== undefined && [table, shelf].some((folder) => has(folder, id) && existsSync(fullFile(folder, id)))) {
      return { id, alt: known.alt, portrait: Boolean(known.portrait), wide: known.wide, tall: known.tall };
    }

    if (!path) {
      nextTemp += 1;
      path = join(temp, `${nextTemp}.${photoKind(bytes)}`);
      await writeFile(path, bytes);
    }
    const made = await encode(id, await straight(path, id));
    notes[id] = { ...notes[id], alt: notes[id]?.alt ?? '', portrait: made.portrait, hash };
    await writeNotes(notes);
    return { id, alt: notes[id].alt, canTurn: true, ...made };
  };

  // For a scan that lies on its side with no tag to say so.
  const turn = async (id) => {
    if (!validId(id) || !sources.has(id) || has(table, id)) throw problem('Only a photo you have just added can be turned.', 409);
    const made = await encode(id, await turned(sources.get(id), 90));
    const notes = await readNotes();
    notes[id] = { ...notes[id], portrait: made.portrait };
    await writeNotes(notes);
    return { id, canTurn: true, ...made };
  };

  const isPortrait = async (path) => {
    const head = Buffer.alloc(30);
    const file = await open(path);
    try {
      await file.read(head, 0, 30, 0);
    } finally {
      await file.close();
    }
    return (head.readUInt16LE(28) & 0x3fff) > (head.readUInt16LE(26) & 0x3fff);
  };

  const save = async (wanted, base) => {
    const layout = cleanLayout(wanted);
    const before = await readLayout();
    if (base !== before.version) {
      throw Object.assign(problem('The saved layout was changed somewhere else after you opened this page. Save again to replace it, or reload to see it.', 409), { version: before.version });
    }
    for (const print of layout.prints) {
      const folder = [table, shelf].find((place) => has(place, print.id));
      if (!folder) throw problem(`The picture files for ${print.id} are missing.`);
      if ((await isPortrait(files(folder, print.id)[1])) !== Boolean(print.portrait)) throw problem(`Wrong shape for ${print.id}.`);
    }

    // In this order the site always has every picture its layout names, even if
    // this stops partway.
    const notes = await readNotes();
    for (const { id } of layout.prints) {
      if (has(table, id)) continue;
      const to = files(table, id);
      for (const [i, from] of files(shelf, id).entries()) await copyWhole(from, to[i]);
      if (existsSync(fullFile(shelf, id))) await copyWhole(fullFile(shelf, id), fullFile(table, id));
    }
    const text = writeLayout(layout);
    if (text !== before.text) {
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      await writeWhole(join(earlier, `${stamp}.json`), before.text);
      await writeWhole(layoutFile, text);
    }
    for (const print of [...before.layout.prints, ...layout.prints]) {
      const { id, ...rest } = print;
      notes[id] = { ...notes[id], portrait: false, ...rest };
    }
    await writeNotes(notes);

    const kept = new Set(layout.prints.map((print) => print.id));
    for (const name of await readdir(table)) {
      const id = name.match(/^(.+?)(?:-thumb|-full)?\.webp$/)?.[1];
      if (!id || !validId(id) || kept.has(id)) continue;
      await copyWhole(join(table, name), join(shelf, name));
      await rm(join(table, name));
    }
    for (const id of kept) for (const path of [...files(shelf, id), fullFile(shelf, id)]) await rm(path, { force: true });
    const old = (await readdir(earlier)).filter((name) => name.endsWith('.json')).sort();
    for (const name of old.slice(0, -KEEP_EARLIER)) await rm(join(earlier, name));
    return state();
  };

  const previous = async () => {
    const { text } = await readLayout();
    const names = (await readdir(earlier)).filter((name) => name.endsWith('.json')).sort().reverse();
    for (const name of names) {
      const old = await readFile(join(earlier, name), 'utf8');
      if (old === text) continue;
      const layout = cleanLayout(JSON.parse(old));
      if (layout.prints.every(({ id }) => has(table, id) || has(shelf, id))) return layout;
    }
    return null;
  };

  async function state() {
    const { layout, version } = await readLayout();
    const notes = await readNotes();
    const onTable = new Set(layout.prints.map((print) => print.id));
    const off = Object.entries(notes)
      .filter(([id]) => validId(id) && !EXCLUDED.includes(id) && !onTable.has(id) && has(shelf, id))
      .map(([id, { alt, portrait, wide, tall }]) => ({ id, alt, portrait: Boolean(portrait), wide, tall }));
    const known = new Set([...onTable, ...off.map((print) => print.id)]);
    const offered = (await galleryFiles()).filter((file) => !known.has(file.id)).map(({ id, name }) => ({ id, name }));
    return { layout, version, off, offered, hasPrevious: Boolean(await previous()) };
  }

  // Small previews of the offered originals, made once each.
  const peeks = new Map();
  const peek = async (id) => {
    const file = (await galleryFiles()).find((item) => item.id === id);
    if (!file) throw problem('Not found.', 404);
    if (!peeks.has(id)) {
      const making = straight(file.path, id, 480).then((image) => image.path);
      peeks.set(id, making);
      making.catch(() => peeks.delete(id));
    }
    return peeks.get(id);
  };

  // A picture on the table, or on the shelf waiting to be saved onto it.
  const picture = (name) => {
    const id = name.match(/^([a-z0-9-]+?)(?:-thumb|-full)?\.webp$/)?.[1];
    if (!id || !validId(id)) return null;
    return [table, shelf].map((folder) => join(folder, name)).find(existsSync) ?? null;
  };

  // One change on disk at a time.
  let busy = Promise.resolve();
  const inTurn = (work) => (...args) => {
    const next = busy.then(() => {
      mkdirSync(earlier, { recursive: true });
      return work(...args);
    });
    busy = next.catch(() => {});
    return next;
  };

  return {
    temp,
    state: inTurn(state),
    add: inTurn(add),
    turn: inTurn(turn),
    remake: inTurn(remake),
    save: inTurn(save),
    previous: inTurn(previous),
    peek,
    picture,
    close: () => rmSync(temp, { recursive: true, force: true }),
  };
}
