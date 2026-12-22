// Where a print may lie. Both the table and arrange mode place prints with this,
// so a print stays where it was put.

import { CARD_RATIO } from './photoPaper.js';

export const MAX_REST_ANGLE = 14;

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

// Half the space that paper of this width and height covers once turned.
export const turnedBox = (w, h, angle) => {
  const c = Math.abs(Math.cos((angle * Math.PI) / 180));
  const s = Math.abs(Math.sin((angle * Math.PI) / 180));
  return { w: (w * c + h * s) / 2, h: (w * s + h * c) / 2 };
};

export const halfBox = (portrait, angle, length) =>
  turnedBox((portrait ? CARD_RATIO : 1) * length, (portrait ? 1 : CARD_RATIO) * length, angle);

// A print may hang off the sides a little, but always with plenty left to
// grab, and never over the heading. `size` is the table's width and height and
// the length of a print, in pixels.
export const restSpot = (portrait, x, y, angle, size) => {
  const r = clamp(angle, -MAX_REST_ANGLE, MAX_REST_ANGLE);
  const half = halfBox(portrait, r, size.print);
  return {
    x: clamp(x, half.w * 0.5, size.w - half.w * 0.5),
    y: clamp(y, Math.min(half.h, size.h / 2), size.h - half.h * 0.5),
    r,
  };
};

// Ids from the bottom of the pile up.
export const pileFor = (layout, tall) =>
  (tall && layout.tallPile) || layout.prints.map((print) => print.id);
