// The two prints in About are a second surface for the photo table's own motion code.
// This says only what differs: where they lie, where they may be put down, and when
// they drop. Their weight, handling and timing belong to photoTableMotion.js.

import { createPhotoTable } from './photoTableMotion.js';
import { MAX_REST_ANGLE, turnedBox } from './photoPlacement.js';

const EDGE = 6; // kept free at the edges of the screen, in pixels
const CLEAR = 12; // and around the words

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

// The nearest spot where a print of this size covers none of `words` and is all on the
// screen. The best one is always straight across or down from here, or in a corner
// between two limits, so those are all there is to try.
export function freeSpot(x, y, half, words, { w, h }) {
  const left = Math.min(half.w + EDGE, w / 2);
  const top = Math.min(half.h + EDGE, h / 2);
  const inside = (spot) => [clamp(spot[0], left, w - left), clamp(spot[1], top, h - top)];
  const isFree = ([sx, sy]) => words.every((box) =>
    sx + half.w <= box.left + 0.01 || sx - half.w >= box.right - 0.01 ||
    sy + half.h <= box.top + 0.01 || sy - half.h >= box.bottom - 0.01);
  const start = inside([x, y]);
  if (isFree(start)) return start;
  const across = [start[0], ...words.flatMap((box) => [box.left - half.w, box.right + half.w])];
  const down = [start[1], ...words.flatMap((box) => [box.top - half.h, box.bottom + half.h])];
  let best = null;
  for (const sx of across) {
    for (const sy of down) {
      const spot = inside([sx, sy]);
      const far = Math.hypot(spot[0] - x, spot[1] - y);
      if ((!best || far < best.far) && isFree(spot)) best = { spot, far };
    }
  }
  return best?.spot ?? start; // no room at all: a window smaller than any phone
}

// `lockup` returns the left end of the settled heading, in pixels.
export function createAboutPrints(panel, layout, onHeld, thumbs, { files, lockup }) {
  const copy = document.querySelector('.about-copy');
  const target = document.querySelector('.about-target');
  let words = [];

  return createPhotoTable(panel, layout, onHeld, thumbs, {
    // The style sheet composes them. A print that the motion code has moved is asked
    // where it would lie without that.
    placeOf({ contact, data }) {
      const moved = contact.style.transform;
      contact.style.transform = '';
      const { e, f } = new DOMMatrix(getComputedStyle(contact).transform);
      contact.style.transform = moved;
      return [e + contact.offsetWidth / 2, f + contact.offsetHeight / 2, data.turn];
    },
    // The settled heading and the biography, from their layout, so that the scroll does
    // not matter. Nothing fits above the biography on a phone.
    measure({ w }) {
      const top = copy.offsetTop;
      const left = copy.offsetLeft;
      const narrow = window.matchMedia('(max-width: 600px)').matches;
      words = [
        { left: left - CLEAR, right: w, top: top - CLEAR, bottom: top + copy.offsetHeight + CLEAR },
        { left: narrow ? 0 : Math.min(lockup() || left, left) - CLEAR, right: w, top: narrow ? 0 : target.offsetTop - CLEAR, bottom: top },
      ];
    },
    restSpot({ sheet }, x, y, angle, size) {
      const r = clamp(angle, -MAX_REST_ANGLE, MAX_REST_ANGLE);
      const half = turnedBox(sheet.halfW * 2 * size.print, sheet.halfH * 2 * size.print, r);
      const [sx, sy] = freeSpot(x, y, half, words, size);
      return { x: sx, y: sy, r };
    },
    // The photograph with his father is a small file: at most one and a half screen pixels to each
    // of its own, but never smaller than where it lies.
    longestOf({ sheet, data }, { print }) {
      const most = Math.max(...(files[data.id]?.pixels ?? data.pixels));
      const side = (most * 1.5) / (window.devicePixelRatio || 1) / (Math.max(sheet.halfW, sheet.halfH) * 2 - 0.054);
      return Math.max(print * 1.1, side);
    },
    filesOf: ({ id }) => files[id] ?? {},
    // Two prints a tenth of a second apart land as one. The second leaves while the
    // first is on its way down and lands after it lies flat.
    dropEvery: 0.3,
    startWith: 1,
    // The graduation photograph fills the screen, or more than half of it is still there
    // on the way down to Career.
    settled: ({ intersectionRatio, boundingClientRect: { top } }) =>
      intersectionRatio >= 0.98 || (intersectionRatio >= 0.45 && top < 0),
    pause: 850,
    room: (viewH) => clamp(viewH * 0.13, 92, 112), // for the caption
    between: true,
  });
}
