// The arrangement being worked on, and what can be said about it. No page code.
//   { prints: [{ id, alt, portrait, wide, tall }], widePile: [id], tallPile: [id] }
import { halfBox, restSpot } from '../src/photoPlacement.js';

export const SCREENS = {
  wide: { w: 1440, h: 800 }, // a laptop's browser window
  tall: { w: 390, h: 664 }, // a phone's, with the browser's bars showing
};
// Others to check: a print clear on one screen can be covered on another.
const OTHERS = {
  wide: [[1920, 970], [1280, 640], [1180, 820]],
  tall: [[375, 553], [430, 760], [820, 1106]],
};
// In a deep pile most prints are partly covered, so it speaks up only when
// there is little left to see or to take hold of.
const COVERED = 0.18; // of a print still in sight
const COVERED_ELSEWHERE = 0.12; // the same on the other screens
const OFF = 0.65; // of a print still on the table

const round = (value) => Math.round(value * 100) / 100 + 0;

// The same sums as photo-table.css.
export const tableSize = (viewW, viewH, percent = 100) => {
  const head = Math.min(128, Math.max(88, viewH * 0.13));
  const h = Math.max(viewH, 544) - head;
  const print = viewW <= viewH ? Math.min(viewW * 0.52, h * 0.29) : Math.min(viewW * 0.25, h * 0.47);
  return { w: viewW, h, head, print: Math.round((print * percent) / 100) };
};
export const screenSize = (view, percent) => tableSize(SCREENS[view].w, SCREENS[view].h, percent);

export const open = (layout) => ({
  size: { ...layout.size },
  prints: layout.prints.map((print) => ({ ...print, portrait: Boolean(print.portrait) })),
  widePile: layout.prints.map((print) => print.id),
  tallPile: [...layout.tallPile],
});
export const close = ({ size, prints, widePile, tallPile }) => ({
  size,
  prints: widePile.map((id) => {
    const { alt, portrait, wide, tall } = prints.find((print) => print.id === id);
    return { id, alt: alt.trim().replace(/\s+/g, ' '), ...(portrait ? { portrait } : {}), wide, tall };
  }),
  tallPile,
});

const pileKey = (view) => (view === 'tall' ? 'tallPile' : 'widePile');
export const pileIn = (doc, view) => doc[pileKey(view)];

// Where a print lies, in pixels, exactly as the site will lay it.
export const spot = (print, view, size) =>
  restSpot(print.portrait, (print[view][0] / 100) * size.w, (print[view][1] / 100) * size.h, print[view][2], size);

// Keeps a wanted place within reach, so nothing shifts after it is let go.
export const placeAt = (print, view, x, y, angle, size) => {
  const rest = restSpot(print.portrait, x, y, angle, size);
  return [round((rest.x / size.w) * 100), round((rest.y / size.h) * 100), round(rest.r)];
};

export const change = (doc, id, fields) => ({
  ...doc,
  prints: doc.prints.map((print) => (print.id === id ? { ...print, ...fields } : print)),
});

export const remove = (doc, id) => ({
  ...doc,
  prints: doc.prints.filter((print) => print.id !== id),
  widePile: doc.widePile.filter((other) => other !== id),
  tallPile: doc.tallPile.filter((other) => other !== id),
});

export const reorder = (doc, view, id, how) => {
  const key = pileKey(view);
  const from = doc[key].indexOf(id);
  const pile = doc[key].filter((other) => other !== id);
  const to = { front: pile.length, back: 0, up: from + 1, down: from - 1 }[how];
  pile.splice(Math.min(pile.length, Math.max(0, to)), 0, id);
  return { ...doc, [key]: pile };
};

const inside = (box, x, y) => {
  const dx = x - box.x;
  const dy = y - box.y;
  return Math.abs(dx * box.c + dy * box.s) <= box.halfW && Math.abs(dy * box.c - dx * box.s) <= box.halfH;
};
const boxOf = (print, view, size) => {
  const { x, y, r } = spot(print, view, size);
  const flat = halfBox(print.portrait, 0, size.print);
  return { x, y, c: Math.cos((r * Math.PI) / 180), s: Math.sin((r * Math.PI) / 180), halfW: flat.w, halfH: flat.h };
};
const STEPS = 15;
const share = (box, test) => {
  let count = 0;
  for (let i = 0; i < STEPS; i += 1) {
    for (let j = 0; j < STEPS; j += 1) {
      const u = (((i + 0.5) / STEPS) * 2 - 1) * box.halfW;
      const v = (((j + 0.5) / STEPS) * 2 - 1) * box.halfH;
      if (test(box.x + u * box.c - v * box.s, box.y + u * box.s + v * box.c)) count += 1;
    }
  }
  return count / (STEPS * STEPS);
};

// How much of each print is in sight, and how much is on the table at all.
export const inSight = (doc, view, size) => {
  const boxes = pileIn(doc, view).map((id) => {
    const print = doc.prints.find((item) => item.id === id);
    return { id, box: boxOf(print, view, size) };
  });
  return boxes.map(({ id, box }, i) => {
    const onTable = (x, y) => x >= 0 && x <= size.w && y <= size.h;
    return {
      id,
      on: share(box, onTable),
      seen: share(box, (x, y) => onTable(x, y) && !boxes.slice(i + 1).some((over) => inside(over.box, x, y))),
    };
  });
};

export const warnings = (doc, view) => {
  const here = inSight(doc, view, screenSize(view, doc.size[view]));
  const others = OTHERS[view].map(([w, h]) => inSight(doc, view, tableSize(w, h, doc.size[view])));
  return here.flatMap(({ id, on, seen }, i) => {
    const device = view === 'tall' ? 'phones' : 'screens';
    if (on < OFF) return [{ id, text: 'Largely off the table' }];
    if (seen < COVERED) return [{ id, text: 'Almost hidden' }];
    if (others.some((list) => list[i].seen < COVERED_ELSEWHERE)) return [{ id, text: `Almost hidden on some ${device}` }];
    return [];
  });
};

// The clearest place for one more print: covers least, and hides nobody.
export const openPlace = (doc, view, portrait) => {
  const size = screenSize(view, doc.size[view]);
  const angle = doc.prints.length % 2 ? 4 : -4;
  const boxes = doc.prints.map((print) => boxOf(print, view, size));
  let best = null;
  for (let x = 14; x <= 86; x += 6) {
    for (let y = 14; y <= 86; y += 6) {
      const place = placeAt({ portrait }, view, (x / 100) * size.w, (y / 100) * size.h, angle, size);
      const box = boxOf({ portrait, [view]: place }, view, size);
      const covers = boxes.reduce((sum, under) => sum + share(under, (px, py) => inside(box, px, py)) ** 2, 0);
      const cost = covers + Math.hypot(x - 50, y - 50) * 0.001;
      if (!best || cost < best.cost) best = { cost, place };
    }
  }
  return best.place;
};

// `at` is where it was dropped in `view`, in pixels; without it, the clearest place.
export const add = (doc, photo, view, at) => {
  const known = (key) => (Array.isArray(photo[key]) ? photo[key] : openPlace(doc, key, photo.portrait));
  const print = { id: photo.id, alt: photo.alt, portrait: photo.portrait, wide: known('wide'), tall: known('tall') };
  if (at) print[view] = placeAt(print, view, at.x, at.y, print[view][2], screenSize(view, doc.size[view]));
  return {
    ...doc,
    prints: [...doc.prints, print],
    widePile: [...doc.widePile, print.id],
    tallPile: [...doc.tallPile, print.id],
  };
};
