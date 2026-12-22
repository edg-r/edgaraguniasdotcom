// Makes the web copies of the pictures on the table again from the originals:
//   npm run photos            all of them
//   npm run photos -- img-4812 img-1530
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { openPhotos } from './photos.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const layout = JSON.parse(await readFile(new URL('../src/photo-layout.json', import.meta.url), 'utf8'));
const wanted = process.argv.slice(2);
const photos = openPhotos(root);
try {
  for (const { id } of layout.prints) {
    if (wanted.length && !wanted.includes(id)) continue;
    const { name, w, h } = await photos.remake(id);
    console.log(`${id}  ${w} x ${h}  from ${name}`);
  }
} finally {
  photos.close();
}
