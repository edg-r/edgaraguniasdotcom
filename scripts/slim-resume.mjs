// node scripts/slim-resume.mjs   Run once after exporting a new resume picture.
// The export wraps every letter in groups of its own, 18,860 elements in all, which the
// browser has to style before it can draw the first one. This takes the empty wrapping
// off. The outlines and their places stay exactly as they were, so it is the same
// vector picture, at half the work.
import { readFile, writeFile } from 'node:fs/promises';

const file = new URL('../public/images/edgar-resume-2027.svg', import.meta.url);
let svg = await readFile(file, 'utf8');
const before = svg.length;

// A letter is one path, not a group with one path in it. Spaces draw nothing.
const spaces = new Set();
svg = svg.replace(/<g id="(glyph[^"]+)">\s*(?:<path d="([^"]*)"\/>)?\s*<\/g>\s*/g, (all, id, d) => {
  if (d?.trim()) return `<path id="${id}" d="${d}"/>`;
  spaces.add(id);
  return '';
});
svg = svg.replace(/<use xlink:href="#([^"]+)"[^>]*\/>\s*/g, (use, id) => (spaces.has(id) ? '' : use));
// Letters of one color that follow each other share one group.
const twoGroups = /(<g fill="([^"]*)" fill-opacity="1">(?:<use [^>]*\/>\s*)*)<\/g>\s*<g fill="\2" fill-opacity="1">\s*((?:<use [^>]*\/>\s*)*)<\/g>/g;
svg = svg.replace(/(<g fill="[^"]*" fill-opacity="1">)\s+/g, '$1');
for (let last = ''; last !== svg;) {
  last = svg;
  svg = svg.replace(twoGroups, '$1$3</g>');
}
svg = svg.replace(/>\s+</g, '><');

await writeFile(file, svg);
console.log(`${before} to ${svg.length} bytes, ${svg.match(/<use/g).length} letters`);
