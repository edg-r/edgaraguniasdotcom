// The layout file: what may be in it, and how it is written.

export const ID = /^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$/;
export const validId = (id) => typeof id === 'string' && ID.test(id) && !id.endsWith('-thumb');
export const MAX_PRINTS = 80;
export const MAX_ALT = 300;

const fail = (message) => { throw Object.assign(new Error(message), { status: 400 }); };
const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const onlyKeys = (value, keys) => Object.keys(value).every((key) => keys.includes(key));

const cleanPlace = (place, id) => {
  if (!Array.isArray(place) || place.length !== 3 || !place.every(Number.isFinite)) fail(`Bad position for ${id}.`);
  const [x, y, r] = place;
  if (x < -10 || x > 110 || y < -10 || y > 110 || Math.abs(r) > 14) fail(`${id} is too far off the table.`);
  return place.map((value) => Math.round(value * 100) / 100 + 0);
};

// Returns a clean copy, or throws an error that says what is wrong.
export function cleanLayout(layout) {
  if (!isObject(layout) || !onlyKeys(layout, ['size', 'prints', 'tallPile'])) fail('This is not a photo layout.');
  const { size = { wide: 100, tall: 100 }, prints, tallPile } = layout;
  if (!isObject(size) || !onlyKeys(size, ['wide', 'tall']) ||
    ![size.wide, size.tall].every((value) => Number.isFinite(value) && value >= 40 && value <= 100)) fail('Bad print size.');
  if (!Array.isArray(prints) || !prints.length) fail('The table needs at least one photo.');
  if (prints.length > MAX_PRINTS) fail(`The table holds at most ${MAX_PRINTS} photos.`);
  const seen = new Set();
  const clean = prints.map((print) => {
    if (!isObject(print) || !onlyKeys(print, ['id', 'alt', 'portrait', 'wide', 'tall'])) fail('A photo has unknown fields.');
    if (!validId(print.id)) fail('A photo has a bad name.');
    if (seen.has(print.id)) fail(`${print.id} is on the table twice.`);
    seen.add(print.id);
    if (typeof print.alt !== 'string' || !print.alt.trim()) fail(`${print.id} needs a description.`);
    if (print.alt.length > MAX_ALT) fail(`The description of ${print.id} is too long.`);
    if (print.portrait !== undefined && typeof print.portrait !== 'boolean') fail(`Bad shape for ${print.id}.`);
    return {
      id: print.id,
      alt: print.alt.trim().replace(/\s+/g, ' '),
      ...(print.portrait ? { portrait: true } : {}),
      wide: cleanPlace(print.wide, print.id),
      tall: cleanPlace(print.tall, print.id),
    };
  });
  if (!Array.isArray(tallPile) || tallPile.length !== clean.length || new Set(tallPile).size !== clean.length ||
    !tallPile.every((id) => seen.has(id))) fail('The phone pile does not match the photos.');
  return { size: { wide: Math.round(size.wide), tall: Math.round(size.tall) }, prints: clean, tallPile: [...tallPile] };
}

// One field to a line, so a change reads clearly in Git.
export function writeLayout({ size, prints, tallPile }) {
  const place = (value) => `[${value.join(', ')}]`;
  const rows = prints.map((print) => [
    '    {',
    `      "id": ${JSON.stringify(print.id)},`,
    `      "alt": ${JSON.stringify(print.alt)},`,
    ...(print.portrait ? ['      "portrait": true,'] : []),
    `      "wide": ${place(print.wide)},`,
    `      "tall": ${place(print.tall)}`,
    '    }',
  ].join('\n'));
  const pile = tallPile.map((id) => `    ${JSON.stringify(id)}`).join(',\n');
  return `{\n  "size": { "wide": ${size.wide}, "tall": ${size.tall} },\n  "prints": [\n${rows.join(',\n')}\n  ],\n  "tallPile": [\n${pile}\n  ]\n}\n`;
}
