// Motion for the photo table. Every print is a small body with a position, an
// angle, a height above the table, a tilt, and a bend, each a value with a
// velocity. One loop springs those values toward wherever the print should be.
// Nothing plays a fixed animation once it can be touched, so any movement can
// be interrupted from exactly where it is.
//
//   table: resting, or sliding to rest at (tx, ty, tr)
//   fall:  dropping in from above the screen, before the first landing
//   drag:  hanging from the pointer by the point where it was grabbed
//   pull:  waiting under the prints on top of it while they part, by itself
//   held:  up at the viewer's face, facing them
//
// photoTableGL.js draws the prints as stiff sheets. If WebGL is missing or its
// context is lost, the same values move plain DOM prints instead, always flat.

import {
  apart,
  buildMesh,
  buildShadow,
  CARD_RATIO,
  clearance,
  contact,
  createSheet,
  extent,
  footprintContains,
  heightAt,
  MAX_TIP,
  meshContains,
  overlaps,
  rimOf,
  shapeSheet,
  surface,
  wayClear,
} from './photoPaper.js';
import { MAX_REST_ANGLE, pileFor, restSpot } from './photoPlacement.js';
import { canCarry, openCourier } from './photoCopies.js';
import { createRenderer } from './photoTableGL.js';

const LIFT = 0.11; // height of one unit of lift, as a share of the print
const DROP_EVERY = 0.1; // seconds between one print entering and the next
const DROP_ALL = 2.3; // and most between the first and the last, however many there are
const START_WITH = 12; // pictures to have before the first print drops
const PATIENCE = 2.5; // seconds to wait for one late picture before going past it
const REACH = 2; // how many prints up the pile a raised one can lift
const PART_PACE = 17; // how quickly the prints on a covered one get out of its way
const PART_TIP = 0.42; // how steeply they tip up toward it, in radians
const PART_EVERY = 0.012; // seconds between one of them starting and the next
const STRAY = 0.02; // farthest others can push a print from its place, in prints
const GLIDE = 8; // how quickly a released print stops, per second
const SKID = 14; // and one that has just dropped onto the table
const WEIGHT = 45; // how hard a raised side falls, radians per second squared
const MAX_SPEED = 1500;
const HOLD_MS = 190; // a finger resting this long lifts the print
const DIM_Z = 1000;
const DIM = 0.76;

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const mix = (from, to, amount) => from + (to - from) * amount;
const soften = (value, limit) => limit * Math.tanh(value / limit);
const radians = (degrees) => (degrees * Math.PI) / 180;

// A fresh angle that is never quite straight and never far from upright.
const looseAngle = () => (Math.random() < 0.5 ? -1 : 1) * (2 + Math.random() * 6);

// The same scatter of numbers on every visit, so the fall can be tuned by eye.
const seeded = (seed) => {
  let state = seed;
  return (low, high) => {
    state = (state * 16807) % 2147483647;
    return low + ((state - 1) / 2147483646) * (high - low);
  };
};

export function createPhotoTable(panel, layout, onHeld) {
  const data = layout.prints;
  const table = panel.querySelector('.photo-table');
  const canvas = panel.querySelector('.table-canvas');
  const dim = panel.querySelector('.table-dim');
  const putBackButton = panel.querySelector('.table-put-back');
  const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reduce = reduceQuery.matches;
  const tallQuery = window.matchMedia('(max-aspect-ratio: 1/1)');

  const prints = Array.from(table.children, (el, i) => ({
    el,
    index: i,
    data: data[i],
    sheet: createSheet(Boolean(data[i].portrait)),
    card: el.querySelector('.print-card'),
    contact: el.querySelector('.is-contact'),
    lifted: el.querySelector('.is-lifted'),
    img: el.querySelector('img'),
    full: el.querySelector('.print-full'),
    sheen: el.querySelector('.print-sheen'),
    portrait: Boolean(data[i].portrait),
    mode: 'table',
    // x, y: center. r: turn. p: 0 on the table, 1 in the hand. l: lift.
    // rx, ry: tilt out of the plane.
    now: { x: 0, y: 0, r: 0, p: 0, l: 0, rx: 0, ry: 0 },
    speed: { x: 0, y: 0, r: 0, p: 0, l: 0, rx: 0, ry: 0 },
    tx: 0,
    ty: 0,
    tr: 0,
    moved: false,
    waiting: true, // not on the table yet, and not shown
    fall: null,
    landing: false,
    skid: false, // came down from the air, so it stops short
    awake: true,
    big: false,
    // The larger copies: which are here, how far each has come in, who brings them.
    has: { hand: false, full: false },
    sharp: 0,
    fine: 0,
    courier: null,
    plain: [], // the same as images, without WebGL
    home: { x: 0, y: 0, r: 0 }, // where it was put; others push it off this a little
    // Coming up through the pile, and for how long.
    emerging: false,
    since: 0,
    through: false, // let go, but far enough out to come up anyway
    from: null,
    tug: 0,
    // Moved aside for the print `by`: which way, how far, and how much of that.
    part: null,
    shade: 1, // of the shadows that prints above throw on it
    cast: 1, // of its own shadow
    rim: null, // the offsets of its edge in the mesh, and that edge on screen
    edge: new Float64Array(16),
    load: null,
  }));
  // Landscape and portrait screens may stack the prints differently.
  const pileOf = (tall) => pileFor(layout, tall).map((id) => prints.find((print) => print.data.id === id));
  let piledTall = tallQuery.matches;
  const pile = pileOf(piledTall);
  // In a deep pile a landing moves each of its many neighbors less.
  const hush = Math.min(1, 14 / prints.length);
  const dropEvery = Math.min(DROP_EVERY, DROP_ALL / Math.max(1, prints.length - 1));

  const size = { w: 0, h: 0, left: 0, top: 0, print: 0, tall: false, viewW: 0, viewH: 0 };
  let held = null;
  let gesture = null;
  let turn = { rx: 0, ry: 0, r: 0 };
  let lean = { rx: 0, ry: 0 };
  let onScreen = false;
  let raf = 0;
  let last = 0;
  let clock = 0;
  let queue = null;
  let nextDrop = 0;
  let inView = false;
  let ignoreClickUntil = 0;
  let renderer = null;
  let disposed = false;
  let view = { x: 0, y: 0, z: 2000, top: 0, seen: 0 };

  // Bends, covered layers and the fall need the drawn sheets and full motion.
  const paper = () => Boolean(renderer) && !reduce;
  const unit = () => size.print * LIFT;
  const lies = (print) =>
    print.mode === 'table' && !print.waiting && !print.fall && print.now.p < 0.02;

  // Geometry ---------------------------------------------------------------

  const setRest = (print, x, y, angle) => {
    const spot = restSpot(print.portrait, x, y, angle, size);
    print.tx = spot.x;
    print.ty = spot.y;
    print.tr = spot.r;
  };

  // Put down for good, by the layout or by hand.
  const place = (print, x, y, angle) => {
    setRest(print, x, y, angle);
    Object.assign(print.home, { x: print.tx, y: print.ty, r: print.tr });
  };

  // Pushed by another print. However often that happens, it stays by its home,
  // so the pile never spreads and no hole opens in it.
  const nudge = (print, dx, dy, turned) => {
    const { home } = print;
    const x = print.tx + dx - home.x;
    const y = print.ty + dy - home.y;
    const k = Math.min(1, (size.print * STRAY) / (Math.hypot(x, y) || 1));
    setRest(print, home.x + x * k, home.y + y * k, home.r + clamp(print.tr + turned - home.r, -1.2, 1.2));
  };

  const heldLength = (print) => {
    const room = {
      w: size.viewW - 2 * clamp(size.viewW * 0.04, 14, 64),
      h: size.viewH - 2 * clamp(size.viewH * 0.08, 60, 80),
    };
    return print.portrait
      ? Math.min(room.h, room.w / CARD_RATIO)
      : Math.min(room.w, room.h / CARD_RATIO);
  };

  const measure = () => {
    const old = { ...size };
    const rect = table.getBoundingClientRect();
    size.w = rect.width;
    size.h = rect.height;
    size.left = rect.left + window.scrollX;
    size.top = rect.top + window.scrollY;
    size.viewW = document.documentElement.clientWidth;
    size.viewH = window.innerHeight;
    size.panelTop = panel.getBoundingClientRect().top + window.scrollY;
    size.panelH = panel.clientHeight;
    // A phone's address bar changes the height a little as it hides. Keep the
    // taller canvas then instead of rebuilding it mid-scroll.
    const tallest = Math.max(size.panelH, size.viewH);
    const keep = size.canvasW === panel.clientWidth && size.canvasH > tallest && size.canvasH < tallest + 130;
    if (!keep) size.canvasH = tallest;
    size.canvasW = panel.clientWidth;
    renderer?.resize(size.canvasW, size.canvasH);
    size.tall = tallQuery.matches;
    // The contact shadow always keeps the print's size on the table.
    size.print = Math.max(prints[0].contact.offsetWidth, prints[0].contact.offsetHeight);

    for (const print of prints) {
      if (!print.moved) {
        const [x, y, r] = size.tall ? print.data.tall : print.data.wide;
        place(print, (x / 100) * size.w, (y / 100) * size.h, r);
      } else {
        place(print, (print.home.x / old.w) * size.w, (print.home.y / old.h) * size.h, print.home.r);
      }
      if (print.big) setBig(print, true);
      if (print.fall) aimFall(print);
      if (print.mode === 'table' && !print.fall && print.now.p < 0.01) {
        Object.assign(print.now, { x: print.tx, y: print.ty, r: print.tr });
        Object.assign(print.speed, { x: 0, y: 0, r: 0 });
      }
      print.awake = true;
    }
    if (old.w && renderer) render();
    wake();
  };

  const toTable = (event) => ({
    x: event.clientX + window.scrollX - size.left,
    y: event.clientY + window.scrollY - size.top,
  });

  // A print in the hand is laid out at its full size and scaled down to where
  // it lay, so it is sharp for the whole flight instead of only at the end.
  const setBig = (print, big) => {
    print.big = big;
    if (big) print.card.style.setProperty('--print', `${heldLength(print)}px`);
    else print.card.style.removeProperty('--print');
  };

  // Pile order -------------------------------------------------------------

  const stack = () => {
    pile.forEach((print, i) => {
      const inAir = print.mode === 'held' || print.now.p > 0.015;
      const z = String(i + 2 + (inAir ? DIM_Z : 0));
      if (print.z !== z) {
        print.z = z;
        print.el.style.zIndex = z;
      }
    });
  };

  // On top of everything on the table. What is still on its way down from the
  // hand lands on top of that, unless `over` says otherwise.
  const raise = (print, over = false) => {
    pile.splice(pile.indexOf(print), 1);
    let i = pile.length;
    while (!over && i > 0 && pile[i - 1].now.p > 0.015) i -= 1;
    pile.splice(i, 0, print);
    stack();
  };

  // The screen was turned: take up the other pile order, with anything the
  // visitor has moved left on top. Not while a print is on the move.
  const repile = () => {
    if (piledTall === size.tall || queue || held || gesture || prints.some((print) => print.emerging)) return;
    const from = pileOf(piledTall);
    const to = pileOf(size.tall);
    piledTall = size.tall;
    if (to.every((print, i) => print === from[i])) return;
    pile.splice(0, pile.length, ...to.filter((print) => !print.moved), ...pile.filter((print) => print.moved));
    stack();
  };

  // Coming up through the pile --------------------------------------------
  //
  // A covered print is never drawn through the ones on it, and never jumps over
  // them. They tip up and slide aside until there is a gap its own size, and it
  // comes up through that. It changes places with a print above only once the two
  // are apart on screen, so the change itself cannot be seen.

  // How far out a print is, from 0 (just touched) to 1 (all the way): a short drag
  // only stirs the prints on it.
  const effort = (print) => {
    if (print.mode === 'pull' || print.through || gesture?.kind === 'carry') return 1;
    const gone = Math.hypot(print.now.x - print.from.x, print.now.y - print.from.y) / size.print;
    const t = clamp((gone - 0.03) / 0.17, 0, 1);
    return t * t * (3 - 2 * t);
  };

  // Which way a print should give: the shortest, but away from the one coming up
  // and not off the table.
  const chooseWay = (print, other, ahead) => {
    const outX = other.home.x - print.now.x;
    const outY = other.home.y - print.now.y;
    const out = Math.hypot(outX, outY) || 1;
    let best = null;
    for (let i = 0; i < 24; i += 1) {
      const angle = (i / 24) * Math.PI * 2;
      const x = Math.cos(angle);
      const y = Math.sin(angle);
      const far = Math.max(
        wayClear(print, print.now, other, other.home, size.print, x, y),
        wayClear(print, ahead, other, other.home, size.print, x, y),
      ) / size.print;
      const endX = other.home.x + x * far * size.print;
      const endY = other.home.y + y * far * size.print;
      const outside = Math.max(0, -endX, endX - size.w) + Math.max(0, size.print * 0.3 - endY, endY - size.h);
      const cost = far - (0.12 * (x * outX + y * outY)) / out + (outside / size.print) * 2;
      if (!best || cost < best.cost) best = { x, y, cost };
    }
    return best;
  };

  const partAside = (print) => {
    const { now, speed } = print;
    const amount = effort(print);
    const ahead = { x: now.x + speed.x * 0.09, y: now.y + speed.y * 0.09, r: now.r };
    let rank = 0;
    // From the top down, so the pile opens in a quick ripple.
    for (let i = pile.length - 1; pile[i] !== print; i -= 1) {
      const other = pile[i];
      if (!lies(other)) continue;
      const touching = overlaps(print, other, size.print, 0) || !apart(print.edge, other.edge, 2);
      const inWay = touching ||
        wayClear(print, now, other, other.home, size.print, 1, 0) > 0 ||
        wayClear(print, ahead, other, other.home, size.print, 1, 0) > 0;
      if (!inWay) {
        if (other.part) comeBack(other);
        continue;
      }
      if (other.part?.by !== print) {
        const way = chooseWay(print, other, ahead);
        other.part = {
          by: print,
          x: way.x,
          y: way.y,
          far: 0,
          amount: 0,
          wait: rank * PART_EVERY,
          turned: (way.x * (other.home.y - now.y) - way.y * (other.home.x - now.x) > 0 ? -1 : 1) * 3,
        };
      }
      rank += 1;
      const { part } = other;
      let far = wayClear(print, now, other, other.home, size.print, part.x, part.y);
      if (far > size.print * 0.6) {
        // Chased by a drag: it steps out to the side instead, if that is much shorter.
        const way = chooseWay(print, other, ahead);
        const less = wayClear(print, now, other, other.home, size.print, way.x, way.y);
        if (less < far * 0.7) {
          Object.assign(part, { x: way.x, y: way.y });
          far = less;
        }
      }
      // Should it still be in the way after a while, it goes farther.
      const late = touching ? Math.max(0, print.since - 0.35) * 1.5 : 0;
      part.far = far + (0.05 + late) * size.print;
      part.amount = amount;
      other.awake = true;
    }
    return amount;
  };

  // The way is clear: it falls back to where it lay, a touch off.
  const comeBack = (other) => {
    const { part } = other;
    other.part = null;
    other.awake = true;
    const gone = Math.hypot(other.now.x - other.home.x, other.now.y - other.home.y) / size.print;
    if (gone < 0.06) return;
    const push = size.print * 0.012;
    nudge(other, part.x * push, part.y * push, part.turned * 0.2);
  };

  // Left in the layer it has reached.
  const tuckIn = (print) => {
    print.emerging = print.through = false;
    for (const other of prints) if (other.part?.by === print) comeBack(other);
  };

  // Everything but the prints of the entrance that are not down yet.
  const settled = (print) => !print.waiting && !print.fall;

  const findEdge = (print) => {
    print.rim ??= rimOf(print.sheet.cells);
    print.rim.forEach((from, i) => project(print.sheet.mesh, from, print.edge, i * 2));
  };

  // Runs on the shapes about to be drawn.
  const comeUp = (print, dt) => {
    print.since += dt;
    const from = pile.indexOf(print);
    const above = pile.slice(from + 1);
    findEdge(print);
    above.forEach(findEdge);
    const amount = partAside(print);

    // Shadows give way first, so that they do not blink when the order changes.
    const dark = amount < 0.3 ? 1 : 0;
    const k = 1 - Math.exp(-22 * dt);
    print.shade = mix(print.shade, dark, k);
    print.cast = mix(print.cast, dark, k);

    const kept = [];
    for (const other of above) {
      if (
        !lies(other) ||
        !apart(print.edge, other.edge, 2) ||
        kept.some((under) => !apart(under.edge, other.edge, 0))
      ) kept.push(other);
    }
    if (print.shade < 0.05 && kept.length < above.length) {
      const freed = above.filter((other) => !kept.includes(other));
      pile.splice(from, pile.length, ...freed, print, ...kept);
      for (const other of freed) if (other.part) comeBack(other);
      stack();
    }
    if (!pile.slice(pile.indexOf(print) + 1).some(settled)) tuckIn(print);
    print.awake = true;
  };

  // Only one print comes up at a time. Any other stays in the layer it reached.
  const leaveOthers = (print) => {
    for (const other of prints) {
      if (other === print || (!other.emerging && other.mode !== 'pull')) continue;
      if (other.mode === 'pull') other.mode = 'table';
      tuckIn(other);
    }
  };

  // Take a print by hand. Covered, it has to come up through the others.
  const loosen = (print) => {
    leaveOthers(print);
    print.from = { x: print.now.x, y: print.now.y };
    print.since = print.tug = 0;
    print.through = false;
    if (print.part) comeBack(print);
    print.emerging = false;
    if (paper() && print.now.p < 0.02) {
      const above = pile.slice(pile.indexOf(print) + 1).filter(settled);
      [print, ...above].forEach(findEdge);
      print.emerging = above.some((other) =>
        overlaps(print, other, size.print, 0) || !apart(print.edge, other.edge, 2));
    }
    if (!print.emerging) raise(print, print.now.p > 0.015);
    return print.emerging;
  };

  // It gives way a little itself where that saves the others a longer one.
  const startPull = (print, after) => {
    const covers = pile.slice(pile.indexOf(print) + 1).filter(lies);
    let best = null;
    for (let i = 0; i <= 16; i += 1) {
      const angle = (i / 8) * Math.PI * 2;
      const far = i === 16 ? 0 : (i < 8 ? 0.12 : 0.24) * size.print;
      const pose = { x: print.now.x + Math.cos(angle) * far, y: print.now.y + Math.sin(angle) * far, r: print.now.r };
      let cost = (far / size.print) ** 2 * 1.5;
      for (const other of covers) {
        let least = Infinity;
        for (let j = 0; j < 12 && least; j += 1) {
          const way = (j / 12) * Math.PI * 2;
          least = Math.min(least, wayClear(print, pose, other, other.home, size.print, Math.cos(way), Math.sin(way)));
        }
        cost += (least / size.print) ** 2 + (least > 0 ? 0.02 : 0);
      }
      if (!best || cost < best.cost) best = { x: pose.x, y: pose.y, cost };
    }
    print.mode = 'pull';
    print.pull = { after, x: best.x, y: best.y };
  };

  // A landing print pushes a little air under its neighbors.
  const ruffle = (print, strength, shift) => {
    if (reduce) return;
    for (const other of prints) {
      if (other === print || !lies(other)) continue;
      const dx = other.now.x - print.now.x;
      const dy = other.now.y - print.now.y;
      const distance = Math.hypot(dx, dy) || 1;
      const near = 1 - distance / (size.print * 0.95);
      if (near <= 0) continue;
      const push = near * strength * hush;
      other.speed.x += (dx / distance) * push;
      other.speed.y += (dy / distance) * push;
      other.speed.r += (dx > 0 ? 1 : -1) * push * 0.14;
      if (shift) {
        nudge(other, (dx / distance) * push * 0.07, (dy / distance) * push * 0.07, (dx > 0 ? 1 : -1) * push * 0.008);
      }
      other.awake = true;
    }
  };

  // Moving between states --------------------------------------------------

  const announce = () => {
    panel.classList.toggle('is-holding', Boolean(held));
    onHeld(held?.data.id ?? null);
  };

  // A print in the hand gets sharper in two steps: the 1800px copy, then the
  // photograph at its own full size. Neither is fetched before it is picked up.
  const fileOf = (print, kind) => `/images/gallery/${print.data.id}${kind === 'full' ? '-full' : ''}.webp`;

  const asImage = async (print, kind) => {
    const image = new Image();
    image.alt = '';
    image.draggable = false;
    image.src = fileOf(print, kind);
    print.plain.push(image);
    await image.decode();
    return print.plain.includes(image) ? image : null;
  };

  const showCopies = async (print) => {
    if (print.courier || print.plain.length || print.has.full) return;
    if (renderer && canCarry()) {
      print.courier = openCourier(() => {
        print.awake = true;
        wake();
      });
      if (!print.has.hand) print.courier.fetch('hand', fileOf(print, 'hand'), renderer.longest);
      return;
    }
    try {
      for (const kind of ['hand', 'full']) {
        const image = await asImage(print, kind);
        if (!image) return;
        if (!renderer) print.full.append(image);
        else {
          renderer.setHand(print.index, image);
          print.has.hand = true;
          print.awake = true;
          wake();
          return;
        }
      }
    } catch {
      // The copy already there will do.
    }
  };

  const stopCopies = (print) => {
    print.courier?.stop();
    print.courier = null;
    renderer?.dropCopy(print.index, 'coming');
    for (const image of print.plain) image.remove();
    print.plain = [];
  };

  // One piece to a frame, each on its own: a strip, or the smaller sizes made
  // from a finished picture.
  const develop = (print, elapsed) => {
    const { courier, has } = print;
    const item = courier?.take();
    if (item?.size) renderer.startCopy(print.index, courier.kind, item.size);
    else if (item?.pixels) renderer.addStrip(print.index, item);
    else if (item?.done) {
      renderer.finishCopy(print.index, courier.kind);
      has[courier.kind] = true;
    }
    if (has.hand) print.sharp = reduce ? 1 : Math.min(1, print.sharp + elapsed / 0.18);
    if (has.full) print.fine = reduce ? 1 : Math.min(1, print.fine + elapsed / 0.25);
    if (item?.failed || (has.full && courier)) stopCopies(print);
    else if (has.hand && print.sharp === 1 && courier?.kind !== 'full') {
      courier?.fetch('full', fileOf(print, 'full'), renderer.longest);
    }
  };

  // Put down, it gives the full size back at once: that much memory is for one
  // print only. The 1800px copy stays until it lies still.
  const giveBack = (print, elapsed) => {
    print.fine = reduce ? 0 : Math.max(0, print.fine - elapsed / 0.12);
    if (print.fine > 0) return;
    renderer?.dropCopy(print.index, 'full');
    print.has.full = false;
  };

  const pickUp = (print) => {
    if (held) return;
    held = print;
    print.mode = 'held';
    print.fall = null;
    print.landing = false;
    print.moved = true;
    print.pickedAt = performance.now();
    turn = { rx: 0, ry: 0, r: 0 };
    lean = { rx: 0, ry: 0 };
    if (!print.big) setBig(print, true);
    paint(print);
    if (loosen(print)) startPull(print, 'held');
    else raise(print, true);
    showCopies(print);
    print.awake = true;
    print.card.focus({ preventScroll: true });
    announce();
    wake();
  };

  const letGo = (print) => {
    held = null;
    print.mode = 'table';
    if (renderer) stopCopies(print);
    if (print.emerging) tuckIn(print);
    print.landing = print.skid = true;
    print.awake = true;
    announce();
    wake();
  };

  const putBack = () => {
    if (!held) return;
    const print = held;
    if (gesture?.print === print) endGesture();
    setRest(print, print.home.x, print.home.y, print.home.r);
    letGo(print);
    print.card.focus({ preventScroll: true });
  };

  // Pointer ----------------------------------------------------------------

  const grab = (print, point) => {
    const { now } = print;
    const scale = visualLength(print) / size.print;
    const a = radians(-now.r);
    let u = 0;
    let v = 0;
    let dx = (point.x - now.x) / scale;
    let dy = (point.y - now.y) / scale;
    if (renderer && !print.flat) {
      // Bent or in the air: start from the spot on the paper nearest the pointer.
      const { mesh, cells, halfW, halfH } = print.sheet;
      const spot = [0, 0];
      let nearest = Infinity;
      for (let i = 0; i < mesh.length / 6; i += 1) {
        project(mesh, i * 6, spot, 0);
        const away = Math.hypot(point.x - spot[0], point.y - spot[1]);
        if (away >= nearest) continue;
        nearest = away;
        dx = (point.x - spot[0]) / scale;
        dy = (point.y - spot[1]) / scale;
        u = (((i % (cells[0] + 1)) / cells[0]) * 2 - 1) * halfW * size.print;
        v = ((Math.floor(i / (cells[0] + 1)) / cells[1]) * 2 - 1) * halfH * size.print;
      }
    }
    gesture.gx = u + dx * Math.cos(a) - dy * Math.sin(a);
    gesture.gy = v + dx * Math.sin(a) + dy * Math.cos(a);
    print.gripAt = null;
    gesture.point = point;
    gesture.dragging = true;
    print.mode = 'drag';
    print.fall = null;
    print.skid = false;
    print.moved = true;
    print.awake = true;
    print.tr = clamp(now.r, -MAX_REST_ANGLE, MAX_REST_ANGLE);
    loosen(print);
    panel.classList.add('is-dragging');
    wake();
  };

  // From the print's center to the point where it is being held.
  const grip = (print) => {
    if (print.gripAt) return print.gripAt;
    const scale = visualLength(print) / size.print;
    const a = radians(print.now.r);
    return [
      (gesture.gx * Math.cos(a) - gesture.gy * Math.sin(a)) * scale,
      (gesture.gx * Math.sin(a) + gesture.gy * Math.cos(a)) * scale,
    ];
  };

  const release = (print, glide) => {
    const { now, speed } = print;
    // Measured from the pointer, so a flick quicker than a frame still counts.
    const [armX, armY] = grip(print);
    const x = gesture.point.x - armX;
    const y = gesture.point.y - armY;
    const fast = Math.hypot(speed.x, speed.y);
    if (fast > MAX_SPEED) {
      speed.x *= MAX_SPEED / fast;
      speed.y *= MAX_SPEED / fast;
    }
    if (now.p > 0.04) {
      // Still on its way down from the hand: land where the pointer let go.
      place(print, gesture.point.x, gesture.point.y, print.tr);
      print.skid = true;
    } else if (glide) {
      place(print, x + speed.x / GLIDE, y + speed.y / GLIDE, now.r + speed.r / 14);
    } else {
      place(print, x, y, now.r);
    }
    if (print.emerging) {
      if (effort(print) > 0.5) print.through = true;
      else tuckIn(print);
    }
    print.mode = 'table';
    print.landing = true;
    print.awake = true;
    wake();
  };

  function endGesture() {
    if (!gesture) return;
    gesture.print.gripAt = null;
    window.clearTimeout(gesture.holdTimer);
    gesture = null;
    panel.classList.remove('is-dragging', 'is-turning');
  }

  // The print under a point as drawn: bent, tilted, half slid out or in the air.
  function project(mesh, from, to, at) {
    const near = view.z / Math.max(1, view.z - mesh[from + 2]);
    to[at] = view.x + (mesh[from] - view.x) * near;
    to[at + 1] = view.y + (mesh[from + 1] - view.y) * near;
  }
  const pick = ({ x, y }) => {
    for (let i = pile.length - 1; i >= 0; i -= 1) {
      const print = pile[i];
      if (print.waiting || (held && print !== held)) continue;
      const hit = print.flat
        ? footprintContains(print, size.print, x, y)
        : meshContains(print.sheet, x, y, project);
      if (hit) return print;
    }
    return null;
  };

  const onPointerDown = (event) => {
    panel.classList.add('by-pointer');
    if (gesture || event.button !== 0 || event.ctrlKey) return;
    if (event.target.closest('a, .table-put-back')) return;
    const point = toTable(event);
    const target = event.target.closest('.print-card');
    const picked = renderer ? pick(point) : prints.find((item) => item.card === target);
    // The buttons stay flat while the paper bends, so a click may land on a
    // button whose print is not under the pointer. Only the paper counts.
    ignoreClickUntil = performance.now() + 700;
    const base = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      travel: 0,
      point,
    };

    if (held) {
      if (picked === held) {
        // On the print: turn it in the hand.
        gesture = { ...base, kind: 'turn', print: held, from: { ...turn } };
        held.card.setPointerCapture(event.pointerId);
        panel.classList.add('is-turning');
      } else {
        // On the table: the print comes down to the pointer at once, and
        // stays with it until it is let go. A click drops it on the spot; a
        // press and drag carries it.
        const print = held;
        print.gripAt = null;
        gesture = { ...base, kind: 'carry', print };
        panel.setPointerCapture(event.pointerId);
        held = null;
        announce();
        grab(print, point);
        gesture.gx = 0;
        gesture.gy = 0;
        print.tr = looseAngle();
        // Keep focus on the print instead of losing it to the page.
        event.preventDefault();
        print.card.focus({ preventScroll: true });
      }
      return;
    }

    const print = picked;
    if (!print || print.waiting) return;
    gesture = {
      ...base,
      kind: 'move',
      print,
      touch: event.pointerType === 'touch',
    };
    if (gesture.touch) {
      // A finger may be about to scroll the page. Wait for a sideways move or
      // a short hold before taking the print.
      gesture.holdTimer = window.setTimeout(() => {
        if (gesture?.print === print && !gesture.dragging) {
          gesture.heldDown = true;
          grab(print, gesture.point);
        }
      }, HOLD_MS);
    } else {
      print.card.setPointerCapture(event.pointerId);
      grab(print, point);
    }
  };

  const onPointerMove = (event) => {
    if (!gesture) {
      if (held && event.pointerType === 'mouse' && !reduce) {
        const x = clamp((event.clientX / size.viewW) * 2 - 1, -1, 1);
        const y = clamp((event.clientY / size.viewH) * 2 - 1, -1, 1);
        lean = { rx: -5 * y, ry: 6 * x };
        held.awake = true;
        wake();
      }
      return;
    }
    if (event.pointerId !== gesture.id) return;
    const dx = event.clientX - gesture.startX;
    const dy = event.clientY - gesture.startY;
    gesture.travel = Math.max(gesture.travel, Math.hypot(dx, dy));
    gesture.point = toTable(event);
    const { print } = gesture;

    if (gesture.kind === 'turn') {
      const length = visualLength(print);
      const reach = 1100 / Math.max(420, length);
      const armX = (gesture.startX - size.viewW / 2) / length;
      const armY = (gesture.startY - size.viewH / 2) / length;
      turn.ry = soften(gesture.from.ry + dx * 0.13 * reach, 34);
      turn.rx = soften(gesture.from.rx - dy * 0.13 * reach, 28);
      // Pulling a corner around also rolls the print slightly.
      turn.r = soften(gesture.from.r + (armX * dy - armY * dx) * 0.05 * reach, 9);
    } else if (!gesture.dragging && gesture.touch) {
      if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
        window.clearTimeout(gesture.holdTimer);
        grab(print, gesture.point);
      }
    }
    print.awake = true;
    wake();
  };

  const onPointerUp = (event) => {
    if (!gesture || event.pointerId !== gesture.id) return;
    const { print, kind, travel, touch, dragging, heldDown } = gesture;
    const cancelled = event.type === 'pointercancel';
    const tapped = !cancelled && travel < (touch ? 9 : 5);
    ignoreClickUntil = performance.now() + 400;

    if (kind === 'turn') {
      endGesture();
      turn = { rx: 0, ry: 0, r: 0 };
      print.awake = true;
      // Tapping the print puts it back, except on the tail of a double click.
      if (tapped && performance.now() - print.pickedAt > 450) putBack();
      wake();
      return;
    }
    if (kind === 'move' && tapped && !heldDown) {
      endGesture();
      pickUp(print);
      return;
    }
    if (dragging) release(print, !cancelled && !reduce);
    endGesture();
  };

  // Screen readers and the keyboard activate the button without a pointer.
  const onClick = (event) => {
    const print = prints.find((item) => item.card.contains(event.target));
    if (!print || (event.detail !== 0 && performance.now() < ignoreClickUntil)) return;
    if (held === print) putBack();
    else if (!held && !print.waiting) pickUp(print);
  };

  // Once a print is in the finger's grip or in the hand, the page stays put.
  const onTouchMove = (event) => {
    if ((held || gesture?.dragging) && event.touches.length < 2 && event.cancelable) {
      event.preventDefault();
    }
  };
  const onWheel = (event) => {
    if (held && !event.ctrlKey) event.preventDefault();
  };
  const onContextMenu = (event) => {
    if (gesture?.touch) event.preventDefault();
  };

  // Keyboard ---------------------------------------------------------------

  const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

  // Bring a print to the top without a pointer: out from under, then back.
  const surfacePrint = (print) => {
    if (print.mode === 'pull' || print === pile[pile.length - 1]) return;
    if (loosen(print)) startPull(print, 'table');
  };

  const onKeyDown = (event) => {
    if (event.metaKey || event.altKey || event.ctrlKey) return;
    const arrow = arrows[event.key];
    panel.classList.remove('by-pointer');

    if (held) {
      if (event.key === 'Escape') {
        event.preventDefault();
        putBack();
      } else if (event.key === 'Tab') {
        event.preventDefault();
        const next = document.activeElement === putBackButton ? held.card : putBackButton;
        next.focus({ preventScroll: true });
      } else if (arrow) {
        event.preventDefault();
        turn.ry = clamp(turn.ry + arrow[0] * 8, -32, 32);
        turn.rx = clamp(turn.rx - arrow[1] * 8, -24, 24);
        held.awake = true;
        wake();
      } else if (['PageUp', 'PageDown', 'Home', 'End'].includes(event.key)) {
        event.preventDefault();
      } else if ((event.key === 'Enter' || event.key === ' ') && event.repeat) {
        event.preventDefault();
      }
      return;
    }

    const print = prints.find((item) => item.card === event.target);
    if (!print) return;
    if (event.key === 'Enter' && event.repeat) event.preventDefault();
    if (!arrow || gesture) return;
    event.preventDefault();
    const step = event.shiftKey ? 80 : 24;
    if (print.waiting || print.fall) return;
    print.moved = true;
    surfacePrint(print);
    place(print, print.home.x + arrow[0] * step, print.home.y + arrow[1] * step, print.home.r);
    if (!reduce && print.mode === 'table') print.speed.l = 7;
    print.awake = true;
    wake();
  };

  // A print reached with the keyboard comes to the top so it can be seen.
  const onFocus = (event) => {
    const print = prints.find((item) => item.card === event.target);
    if (!print || held || gesture || !print.card.matches(':focus-visible')) return;
    if (print.waiting || print.fall) return;
    leaveOthers(print);
    surfacePrint(print);
    if (!reduce && print.mode === 'table') print.speed.l = 7;
    print.awake = true;
    wake();
  };

  // The loop ---------------------------------------------------------------

  const visualLength = (print) => {
    const length = mix(size.print, heldLength(print), print.now.p);
    // Drawn sheets grow with real perspective; DOM prints have to fake it.
    return renderer ? length : length * (1 + 0.055 * print.now.l);
  };

  // One step of a damped spring. `pace` is how fast it moves, `damping` 1
  // settles without overshoot.
  const spring = (print, key, target, pace, damping, dt) => {
    if (reduce) {
      print.now[key] = target;
      print.speed[key] = 0;
      return;
    }
    const pull = (target - print.now[key]) * pace * pace;
    print.speed[key] += (pull - 2 * damping * pace * print.speed[key]) * dt;
    print.now[key] += print.speed[key] * dt;
  };

  // Down to `target` by its own weight, and stopped dead there. Whatever pushes
  // the target up lifts it.
  const sink = (print, key, target, weight, dt) => {
    if (reduce || print.now[key] <= target) {
      spring(print, key, target, 19, 1, dt);
      return;
    }
    const { now, speed } = print;
    if (speed[key] > 0) speed[key] *= Math.exp(-25 * dt);
    speed[key] -= weight * dt;
    now[key] += speed[key] * dt;
    if (now[key] <= target) {
      now[key] = target;
      speed[key] = 0;
    }
  };

  const step = (print, dt) => {
    const { now, speed } = print;

    if (print.mode === 'held') {
      const x = size.viewW / 2 + window.scrollX - size.left;
      const y = size.viewH / 2 + window.scrollY - size.top;
      spring(print, 'x', x, 9.5, 0.92, dt);
      spring(print, 'y', y, 9.5, 0.92, dt);
      spring(print, 'p', 1, 9.5, 0.92, dt);
      spring(print, 'l', 0, 9.5, 1, dt);
      const turning = gesture?.kind === 'turn';
      const pace = turning ? 26 : 10;
      const damping = turning ? 1 : 0.62;
      const leaning = turning ? 0 : 1;
      spring(print, 'r', turn.r, pace, damping, dt);
      spring(print, 'rx', turn.rx + lean.rx * leaning, pace, damping, dt);
      spring(print, 'ry', turn.ry + lean.ry * leaning, pace, damping, dt);
      return;
    }

    if (print.mode === 'pull') {
      const { pull } = print;
      spring(print, 'x', pull.x, 12, 1, dt);
      spring(print, 'y', pull.y, 12, 1, dt);
      spring(print, 'r', print.tr, 9, 0.8, dt);
      spring(print, 'p', 0, 11, 1, dt);
      spring(print, 'l', 0.4, 12, 1, dt);
      spring(print, 'rx', 0, 13, 0.8, dt);
      spring(print, 'ry', 0, 13, 0.8, dt);
      return;
    }

    if (print.mode === 'drag') {
      const [armX, armY] = grip(print);
      // Tight to the pointer on the table, gentler while still coming down,
      // and a touch heavier while other prints lie on it.
      const tight = print.emerging ? 38 : 46;
      const pace = mix(tight, 11, clamp(now.p * 5 + Math.max(0, now.l - 1.4) * 0.5, 0, 1));
      spring(print, 'x', gesture.point.x - armX, pace, 1, dt);
      spring(print, 'y', gesture.point.y - armY, pace, 1, dt);
      spring(print, 'p', 0, 11, 1, dt);
      spring(print, 'l', print.emerging ? 0.32 : 1, 17, 1, dt);
      // The body trails the point it hangs from, so it swings when pulled
      // from an edge and stays straight when pulled from the middle.
      const swing = reduce ? 0 : soften((armX * speed.y - armY * speed.x) * 0.00013, 17);
      spring(print, 'r', print.tr + swing, 11, 0.55, dt);
      spring(print, 'rx', soften(-speed.y * 0.008, 9), 13, 0.8, dt);
      spring(print, 'ry', soften(speed.x * 0.008, 11), 13, 0.8, dt);
      return;
    }

    if (print.part) {
      // Aside, and up off the pile, for the print coming through.
      const { part } = print;
      part.wait -= dt;
      const go = part.wait > 0 ? 0 : part.amount;
      spring(print, 'x', print.home.x + part.x * part.far * go, PART_PACE, 1, dt);
      spring(print, 'y', print.home.y + part.y * part.far * go, PART_PACE, 1, dt);
      const rush = Math.hypot(speed.x, speed.y) / (size.print * 8.5);
      if (rush > 1) {
        speed.x /= rush;
        speed.y /= rush;
      }
      spring(print, 'r', print.home.r + part.turned * go, 14, 1, dt);
      spring(print, 'l', 0.1 + 0.4 * go, 16, 1, dt);
      spring(print, 'p', 0, 14, 1, dt);
      spring(print, 'rx', 0, 18, 1, dt);
      spring(print, 'ry', 0, 18, 1, dt);
      return;
    }

    const flying = now.p > 0.04;
    const pace = flying ? 17 : print.skid ? SKID : GLIDE;
    spring(print, 'x', print.tx, pace, 1, dt);
    spring(print, 'y', print.ty, pace, 1, dt);
    spring(print, 'r', print.tr, 10, 1, dt);
    spring(print, 'rx', 0, 18, 1, dt);
    spring(print, 'ry', 0, 18, 1, dt);
    const ride = print.load?.ride ?? 0;
    // Set down far away, it stays up until it is nearly there, so that it lands
    // where it belongs instead of gliding to it.
    const away = Math.hypot(now.x - print.tx, now.y - print.ty) / size.print - 0.15;
    sink(print, 'p', flying ? Math.min(now.p, clamp(away * 0.3, 0, 0.5)) : 0, 14, dt);
    sink(print, 'l', ride, 170, dt);
    if (print.landing && now.p < 0.002 && now.l < ride + 0.05) {
      print.landing = false;
      if (paper() && !print.emerging) slap(print);
      ruffle(print, 130, true);
    }
  };

  // The fall ---------------------------------------------------------------

  // Each print drops like a stiff card with some weight to it: faster all the
  // way, tipped a little to one side, turning slightly toward its rest. The low
  // edge touches first, the rest slaps down after it, and it skids to a stop.
  const planFall = (print) => {
    const any = seeded(9176 + print.index * 7919);
    for (let i = 0; i < 4; i += 1) any(0, 1);
    const side = print.index % 2 ? 1 : -1;
    print.fall = {
      t: 0,
      // These differ by less than dropEvery, so the prints land in the order
      // they left and the pile needs no reshuffling.
      time: any(0.53 - 0.4 * dropEvery, 0.53 + 0.4 * dropEvery),
      height: any(0.9, 1.15) * size.print,
      from: any(-0.3, 0.3),
      slideX: any(-9, 9),
      slideY: any(26, 42),
      turn: side * any(7, 16),
    };
    // Mostly the trailing side is up, a little left or right of straight back.
    const up = radians(-90 + any(-50, 50) - print.tr);
    const { sheet } = print;
    flatten(sheet);
    sheet.tip = any(0.17, 0.27);
    sheet.tipX = Math.cos(up);
    sheet.tipY = Math.sin(up);
    aimFall(print);
  };

  function aimFall(print) {
    const { fall } = print;
    fall.x1 = print.tx - fall.slideX;
    fall.y1 = print.ty - fall.slideY;
    if (fall.t > 0) return;
    fall.x0 = clamp(print.tx + fall.from * size.print, -size.print * 0.2, size.w + size.print * 0.2);
    // High enough that no corner shows over the top edge of the screen, or of
    // the section when that edge is lower down.
    const near = view.z / (view.z - fall.height * 0.8);
    fall.y0 = view.y - size.viewH / 2 / near - size.print * 0.67;
  }

  const drop = (print, dt) => {
    const { fall, now, speed } = print;
    const old = { ...now };
    fall.t += dt;
    const u = Math.min(1, fall.t / fall.time);
    now.x = mix(fall.x0, fall.x1, u);
    now.y = mix(fall.y0, fall.y1, u * (0.45 + 0.55 * u));
    now.l = (fall.height * (1 - u * u)) / unit();
    now.r = print.tr + fall.turn * (1 - 0.86 * u);
    now.p = now.rx = now.ry = 0;
    for (const key in speed) speed[key] = dt > 0 ? (now[key] - old[key]) / dt : 0;
    if (u < 1) return;

    // The table takes nearly all of its speed at once.
    print.fall = null;
    print.skid = true;
    speed.x = fall.slideX * SKID;
    speed.y = fall.slideY * SKID;
    speed.r *= 0.25;
    speed.l = 0;
    slap(print);
    ruffle(print, 60, false);
  };

  // The side that is still up comes down as fast as the print was falling.
  function slap(print) {
    const { sheet } = print;
    if (sheet.tip < 0.002) return;
    sheet.tipVX = -4 * sheet.tipX;
    sheet.tipVY = -4 * sheet.tipY;
  }

  const launch = () => {
    if (!queue) return;
    if (queue.length && clock >= nextDrop) {
      // Strictly in order, so the pile comes out as arranged even while the
      // pictures are still arriving.
      const i = queue[0].ready ? 0
        : clock - nextDrop > PATIENCE ? queue.findIndex((print) => print.ready) : -1;
      if (i >= 0) {
        const [print] = queue.splice(i, 1);
        print.waiting = false;
        print.awake = true;
        planFall(print);
        raise(print);
        const hand = gesture?.dragging ? gesture.print : held;
        if (hand && !hand.emerging) raise(hand, true);
        nextDrop = Math.max(clock - dropEvery / 2, nextDrop) + dropEvery;
      }
    }
    if (!queue.length && !prints.some((print) => print.fall)) queue = null;
  };

  const maybeDrop = () => {
    if (!inView || queue || !paper() || !prints.every((print) => print.waiting)) return;
    if (!pileOf(size.tall).slice(0, START_WITH).every((print) => print.ready)) return;
    repile();
    queue = [...pile];
    nextDrop = clock;
    wake();
  };

  const showAll = () => {
    // Those still waiting belong on top of the ones that already fell.
    if (queue) for (const print of [...queue]) raise(print);
    queue = null;
    for (const print of prints) {
      if (print.fall || print.waiting) {
        Object.assign(print.now, { x: print.tx, y: print.ty, r: print.tr, p: 0, l: 0, rx: 0, ry: 0 });
      }
      print.waiting = false;
      print.fall = null;
      print.awake = true;
    }
    wake();
  };

  // Bending ----------------------------------------------------------------

  const flatten = (sheet) =>
    Object.assign(sheet, { tip: 0, tipVX: 0, tipVY: 0, bow: 0, bowSpeed: 0 });

  const setTip = (sheet, x, y) => {
    sheet.tip = Math.hypot(x, y);
    if (sheet.tip < 1e-5) return;
    sheet.tipX = x / sheet.tip;
    sheet.tipY = y / sheet.tip;
  };

  // The tip is sprung as a vector, so a sheet pushed first on one side and then
  // on the other rocks over through flat instead of swinging its raised side round.
  const springTip = (sheet, x, y, pace, damping, dt) => {
    const nowX = sheet.tip * sheet.tipX;
    const nowY = sheet.tip * sheet.tipY;
    sheet.tipVX += ((x - nowX) * pace * pace - 2 * damping * pace * sheet.tipVX) * dt;
    sheet.tipVY += ((y - nowY) * pace * pace - 2 * damping * pace * sheet.tipVY) * dt;
    setTip(sheet, nowX + sheet.tipVX * dt, nowY + sheet.tipVY * dt);
  };

  // Let go, the raised side falls flat and stays there. Stiff paper hardly bounces.
  const fallFlat = (sheet, dt) => {
    if (!sheet.tip && !sheet.tipVX && !sheet.tipVY) return;
    const rate = sheet.tipVX * sheet.tipX + sheet.tipVY * sheet.tipY - WEIGHT * dt;
    sheet.tip += rate * dt;
    if (sheet.tip > 0) {
      sheet.tipVX = rate * sheet.tipX;
      sheet.tipVY = rate * sheet.tipY;
    } else {
      sheet.tip = sheet.tipVX = sheet.tipVY = 0;
    }
  };

  const springBow = (sheet, x, y, pace, damping, dt) => {
    // The curve has an axis, not an arrow: turn whichever end is nearer.
    const length = Math.hypot(x, y);
    let target = 0;
    if (length > 1e-4) {
      const way = x * sheet.bowX + y * sheet.bowY < 0 ? -1 : 1;
      const k = Math.abs(sheet.bow) < 0.01 ? 1 : 1 - Math.exp(-10 * dt);
      const bx = mix(sheet.bowX, (x / length) * way, k);
      const by = mix(sheet.bowY, (y / length) * way, k);
      const n = Math.hypot(bx, by) || 1;
      sheet.bowX = bx / n;
      sheet.bowY = by / n;
      target = -length;
    }
    sheet.bowSpeed += ((target - sheet.bow) * pace * pace - 2 * damping * pace * sheet.bowSpeed) * dt;
    sheet.bow += sheet.bowSpeed * dt;
  };

  const bend = (print, lowers, dt) => {
    const { sheet, now, speed } = print;
    const fast = Math.hypot(speed.x, speed.y);
    const substeps = Math.max(1, Math.ceil(dt * 240));
    const h = dt / substeps;
    const each = (run) => { for (let i = 0; i < substeps; i += 1) run(h); };
    print.load = null;

    if (print.mode === 'held') {
      // Turned quickly, a print held by its edges gives a little.
      const x = soften(Math.abs(speed.ry) * 0.0005, 0.045);
      const y = soften(Math.abs(speed.rx) * 0.0005, 0.045);
      each((d) => {
        springTip(sheet, 0, 0, 14, 1, d);
        springBow(sheet, x > y ? x : 0, x > y ? 0 : y, 14, 0.8, d);
      });
      return;
    }

    const a = radians(-now.r);
    const alongX = (speed.x * Math.cos(a) - speed.y * Math.sin(a)) / (fast || 1);
    const alongY = (speed.x * Math.sin(a) + speed.y * Math.cos(a)) / (fast || 1);

    if (print.mode === 'pull') {
      each((d) => {
        springTip(sheet, 0, 0, 14, 1, d);
        springBow(sheet, 0, 0, 14, 1, d);
      });
      return;
    }

    if (print.mode === 'drag') {
      const gx = gesture.gx / size.print;
      const gy = gesture.gy / size.print;
      // Rises at once with a tug and eases off while the print is held still.
      const tug = clamp(fast / 260, 0, 1);
      print.tug = mix(print.tug, tug, 1 - Math.exp(-(tug > print.tug ? 16 : 3) * dt));
      const n = Math.max(0.3, Math.hypot(gx, gy));
      const tip = now.p > 0.05 ? 0 : 0.05 + (print.emerging ? 0.08 * print.tug : 0);
      const trail = soften(fast * 0.0001, 0.05);
      each((d) => {
        springTip(sheet, (gx / n) * tip, (gy / n) * tip, 17, 1, d);
        springBow(sheet, alongX * trail, alongY * trail, 14, 0.8, d);
      });
      return;
    }

    if (print.part) {
      // Propped open like a door, hinged on the side away from the gap.
      const { part } = print;
      const x = -(part.x * Math.cos(a) - part.y * Math.sin(a));
      const y = -(part.x * Math.sin(a) + part.y * Math.cos(a));
      const tip = part.wait > 0 ? 0 : 0.05 + (PART_TIP - 0.05) * part.amount;
      each((d) => {
        springTip(sheet, x * tip, y * tip, 19, 1, d);
        springBow(sheet, 0, 0, 14, 1, d);
      });
      return;
    }

    const push = lowers.length && lies(print) ? contact(print, lowers, size.print, unit()) : null;
    if (push) {
      // Prints on their way aside slip out from under this one: it only stirs.
      const slipping = lowers.some((lower) => lower.part);
      const tip = Math.min(slipping ? 0.07 : MAX_TIP, push.tip);
      const ride = (clearance(sheet, push.x, push.y, tip) * size.print) / unit();
      print.load = { ride: slipping ? Math.min(0.15, ride) : ride };
      print.awake = true;
      each((d) => {
        springTip(sheet, push.x * tip, push.y * tip, 19, 1, d);
        springBow(sheet, 0, 0, 14, 1, d);
      });
      return;
    }

    // Set down from the hand, the trailing side stays up until the rest lands.
    const settling = print.landing && now.p > 0.002;
    const tip = settling ? 0.1 * clamp(fast / 300, 0, 1) : 0;
    each((d) => {
      if (settling) springTip(sheet, -alongX * tip, -alongY * tip, 14, 1, d);
      else fallFlat(sheet, d);
      springBow(sheet, 0, 0, 17, 1, d);
    });
  };

  const isStill = (print) => {
    if (print.mode === 'drag' || print.mode === 'pull' || print.fall || print.part || print.emerging || print.cast < 0.99) return false;
    const { now, speed, sheet } = print;
    for (const key in speed) {
      const tiny = key === 'p' || key === 'l' ? 0.004 : 0.4;
      if (Math.abs(speed[key]) > tiny) return false;
    }
    if (sheet.tip + Math.hypot(sheet.tipVX, sheet.tipVY) + Math.abs(sheet.bow) + Math.abs(sheet.bowSpeed) > 0.004) return false;
    if (print.mode === 'held') {
      const leaning = gesture?.kind === 'turn' ? 0 : 1;
      return (
        Math.abs(now.p - 1) < 0.0008 &&
        Math.abs(now.r - turn.r) < 0.03 &&
        Math.abs(now.rx - turn.rx - lean.rx * leaning) < 0.03 &&
        Math.abs(now.ry - turn.ry - lean.ry * leaning) < 0.03 &&
        !print.courier?.busy &&
        !(print.has.hand && print.sharp < 1) &&
        !(print.has.full && print.fine < 1)
      );
    }
    return (
      !print.load &&
      !print.has.full &&
      Math.abs(now.x - print.tx) < 0.08 &&
      Math.abs(now.y - print.ty) < 0.08 &&
      Math.abs(now.r - print.tr) < 0.02 &&
      Math.abs(now.p) < 0.0008 &&
      Math.abs(now.l) < 0.004 &&
      Math.abs(now.rx) + Math.abs(now.ry) < 0.05
    );
  };

  const settle = (print) => {
    print.awake = false;
    if (print.mode !== 'table') return;
    Object.assign(print.now, { x: print.tx, y: print.ty, r: print.tr, p: 0, l: 0, rx: 0, ry: 0 });
    for (const key in print.speed) print.speed[key] = 0;
    flatten(print.sheet);
    print.emerging = print.through = false;
    print.shade = print.cast = 1;
    if (print.big) setBig(print, false);
    stopCopies(print);
    renderer?.dropCopy(print.index, 'hand');
    print.has.hand = false;
    print.sharp = 0;
    stack();
  };

  // Drawing ----------------------------------------------------------------

  // Places the buttons, which carry focus, names and the pointer cursor, and
  // without WebGL are also what is seen.
  const paint = (print) => {
    const { now } = print;
    let length = visualLength(print);
    let { x, y } = now;
    if (renderer) {
      const near = view.z / (view.z - now.l * unit());
      length *= near;
      x = view.x + (x - view.x) * near;
      y = view.y + (y - view.y) * near;
    }
    const layout = print.big ? heldLength(print) : size.print;
    const flat = print.portrait ? [CARD_RATIO, 1] : [1, CARD_RATIO];
    const move = (w, px, py) =>
      `translate3d(${(px - (w * flat[0]) / 2).toFixed(2)}px, ${(py - (w * flat[1]) / 2).toFixed(2)}px, 0)`;

    print.card.style.transform =
      `${move(layout, x, y)} perspective(${Math.max(1200, length * 1.9).toFixed(0)}px) rotateZ(${now.r.toFixed(3)}deg) ` +
      `rotateX(${now.rx.toFixed(3)}deg) rotateY(${now.ry.toFixed(3)}deg) ` +
      `scale(${(length / layout).toFixed(5)})`;
    print.el.style.opacity = print.waiting ? '0' : '';
    if (renderer) return;

    // The light comes from the upper left, so a shadow slides down and right
    // as its print rises. It stays flat on the table while the print tilts.
    const height = now.l * 12 + now.p * 70;
    const raised = clamp(now.l + now.p * 5, 0, 1);
    const shadow = (el, opacity, dx, dy, grow) => {
      el.style.visibility = opacity > 0.004 ? 'visible' : 'hidden';
      el.style.opacity = opacity.toFixed(3);
      el.style.transform =
        `${move(size.print, now.x + dx, now.y + dy)} rotate(${now.r.toFixed(3)}deg) ` +
        `scale(${((length / size.print) * grow).toFixed(5)})`;
    };
    shadow(print.contact, 1 - raised, height * 0.2, height * 0.4, 1);
    shadow(print.lifted, raised, height * 0.45, height, 0.88);

    const tilt = Math.hypot(now.rx, now.ry);
    print.sheen.style.opacity = (clamp(tilt / 26, 0, 1) * clamp(now.p * 2 + now.l * 0.3, 0, 1)).toFixed(3);
    print.sheen.style.transform =
      `translate3d(${(now.ry * 1.1).toFixed(2)}%, ${(now.rx * -1.1).toFixed(2)}%, 0)`;
  };

  // The eye hangs over the middle of the screen. The canvas is one screen tall
  // and is laid over the section at rest, so it scrolls with the page for free;
  // while a print is in the air it follows the screen instead, so prints can be
  // drawn above the section.
  const look = () => {
    const seen = window.scrollY - size.panelTop;
    const drift = seen - view.seen;
    view.seen = seen;
    view.x = size.viewW / 2 + window.scrollX - size.left;
    view.y = size.viewH / 2 + window.scrollY - size.top;
    // Nearer the table, so lifted edges stand out; further from a held print.
    view.z = Math.max(size.viewW, size.viewH, 900) * mix(1.15, 1.75, dimAmount());
    const rest = size.panelH - size.canvasH;
    const abroad = queue || prints.some((print) => print.now.p > 0.001);
    const top = abroad ? Math.min(rest, seen + (Math.abs(drift) < size.viewH / 2 ? drift : 0)) : rest;
    if (view.top !== top) {
      view.top = top;
      canvas.style.transform = `translate3d(0, ${top}px, 0)`;
    }
  };

  const dimAmount = () => clamp(Math.max(...prints.map((print) => print.now.p)), 0, 1);

  function render() {
    if (!renderer) return;
    const low = [];
    const high = [];
    let spare = null;
    const sheet = (print) => {
      const { now } = print;
      const layer = {
        index: print.index,
        length: visualLength(print),
        turn: radians(now.r),
        shadow: (1 - clamp(now.p * 1.15, 0, 1)) * print.cast,
        sharp: print.sharp,
        fine: print.fine,
        matte: clamp((now.p - 0.1) / 0.8, 0, 1), // the paper shows as it nears the eye
        changed: print.dirty,
      };
      print.dirty = false;
      return layer;
    };
    for (const print of pile) {
      if (print.waiting) continue;
      if (print.emerging) spare = { index: print.index, shade: print.shade };
      (print.now.p > 0.015 ? high : low).push(sheet(print));
    }
    renderer.draw({
      origin: [size.left - window.scrollX, size.top - size.panelTop - view.top],
      eye: [view.x, view.y, view.z],
      layers: [...low, ...high],
      dim: dimAmount() * DIM,
      dimFrom: low.length,
      spare,
    });
  }

  // Height of the paper a shadow falls on, averaged over a small patch so the
  // shadow slides over the edges of raised prints instead of breaking on them.
  const ground = (lowers, x, y) => {
    const patch = size.print * 0.05;
    let sum = 0;
    for (const [dx, dy] of [[0, 0], [patch, 0], [-patch, 0], [0, patch], [0, -patch]]) {
      let height = 0;
      for (const lower of lowers) {
        height = Math.max(height, heightAt(lower, size.print, unit(), x + dx, y + dy));
      }
      sum += height;
    }
    return sum / 5;
  };

  // Bend every sheet from the bottom of the pile up, so each one rests on the
  // final shape of those below it.
  const shapeAll = (dt) => {
    const raised = [];
    for (const print of [...pile]) {
      if (print.waiting) continue;
      const { now, sheet } = print;
      const onTable = print.mode !== 'held' && !print.fall && now.p < 0.02;
      const lowers = onTable && raised.length
        ? raised.filter((lower) => overlaps(lower, print, size.print, 0))
        : [];
      // A raised print lifts what lies on it, and that a little more, but the
      // weight of a deep pile keeps the rest flat.
      print.reach = lowers.length ? 1 + Math.min(...lowers.map((lower) => lower.reach)) : 0;
      if (print.part) print.reach = REACH - 1;
      if (!print.awake && !lowers.length && !print.wasOver && !print.dirty) continue;
      if (dt > 0 && !print.fall && (print.awake || lowers.length)) {
        if (paper()) bend(print, lowers, dt);
        else {
          flatten(sheet);
          print.load = null;
        }
      }
      const length = visualLength(print);
      const lift = now.l * unit();
      shapeSheet(sheet, now);
      buildMesh(sheet, now.x, now.y, length, lift);
      buildShadow(sheet, now.x, now.y, length, lift, lowers.length
        ? (x, y) => ground(lowers, x, y)
        : null);
      print.wasOver = lowers.length > 0;
      print.dirty = true;
      print.flat = sheet.tip < 0.002 && Math.abs(sheet.bow) < 0.002 && now.l < 0.01 && now.p < 0.001 &&
        Math.abs(now.rx) + Math.abs(now.ry) < 0.05;
      if (onTable && !print.flat && print.reach < REACH) raised.push(print);

      // Where the pointer holds the paper, as bent, from the print's center.
      if (print.mode === 'drag' && gesture?.print === print) {
        const p = surface(sheet, gesture.gx / size.print, gesture.gy / size.print);
        const near = view.z / (view.z - lift - p[2] * length);
        print.gripAt = [
          view.x + (now.x + p[0] * length - view.x) * near - now.x,
          view.y + (now.y + p[1] * length - view.y) * near - now.y,
        ];
      }
    }
  };

  const tick = (time) => {
    raf = 0;
    const elapsed = reduce ? 1 / 60 : Math.min(0.05, last ? (time - last) / 1000 : 1 / 60);
    last = time;
    clock += elapsed;
    const steps = Math.max(1, Math.ceil(elapsed * 240));
    look();
    launch();
    repile();

    for (const print of prints) {
      if (!print.awake || print.waiting) continue;
      if (print.fall) drop(print, elapsed);
      else for (let i = 0; i < steps; i += 1) step(print, elapsed / steps);

      if (!print.emerging && print.cast < 1) print.cast = Math.min(1, print.cast + elapsed / 0.15);
      if (renderer && print === held) develop(print, elapsed);
      else if (print.has.full) giveBack(print, elapsed);
    }

    if (renderer) shapeAll(elapsed);
    for (const print of prints) {
      if (print.emerging) comeUp(print, elapsed);
      // Clear of the others: up to the eye, or down on top of the pile.
      if (print.mode === 'pull' && !print.emerging) {
        print.mode = print.pull.after;
        print.landing = print.mode === 'table';
        if (print.mode === 'held') raise(print, true);
      }
      // Something has landed on top of it while it was being dragged about.
      if (print.mode === 'drag' && !print.emerging && paper() && print.now.p < 0.015 &&
        pile.slice(pile.indexOf(print) + 1).some(settled)) {
        print.emerging = true;
        print.since = 0;
      }
    }
    let anyAwake = Boolean(queue);
    for (const print of prints) {
      if (!print.awake) continue;
      if (print.waiting || isStill(print)) {
        settle(print);
        if (renderer && !print.waiting) {
          shapeSheet(print.sheet, print.now);
          buildMesh(print.sheet, print.now.x, print.now.y, visualLength(print), 0);
          buildShadow(print.sheet, print.now.x, print.now.y, visualLength(print), 0, null);
          print.dirty = true;
          print.flat = print.mode === 'table';
        }
      }
      paint(print);
      anyAwake ||= print.awake;
    }

    const up = dimAmount();
    dim.style.opacity = renderer ? '0' : (up * DIM).toFixed(3);
    panel.classList.toggle('is-lifted', up > 0.001);
    panel.classList.toggle('is-raining', Boolean(queue));
    if (up > 0) stack();
    look();
    render();

    if (anyAwake && onScreen) raf = requestAnimationFrame(tick);
    else last = 0;
  };

  function wake() {
    if (!raf && onScreen) raf = requestAnimationFrame(tick);
  }

  // Setup ------------------------------------------------------------------

  const startRenderer = () => {
    try {
      renderer = createRenderer(canvas, prints.map((print) => print.sheet));
    } catch {
      renderer = null;
    }
    panel.classList.toggle('is-gl', Boolean(renderer));
    if (!renderer) return;
    renderer.resize(size.canvasW, size.canvasH);
    for (const print of prints) print.dirty = true;
  };

  // Hand each thumbnail over as it arrives, usually well before it is needed.
  const loadThumbs = async () => {
    const mine = renderer;
    let turnToUpload = Promise.resolve();
    await Promise.all(prints.map(async (print) => {
      const { img } = print;
      if (!img.complete || !img.naturalWidth) {
        await new Promise((resolve) => {
          img.addEventListener('load', resolve, { once: true });
          img.addEventListener('error', resolve, { once: true });
          if (img.complete && img.naturalWidth) resolve();
        });
      }
      await img.decode?.().catch(() => {});
      // One to a frame, so prints can already be falling meanwhile.
      const upload = turnToUpload.then(async () => {
        if (disposed || renderer !== mine) return;
        if (img.naturalWidth) mine.setThumb(print.index, img);
        print.ready = true;
        print.awake = true;
        maybeDrop();
        await new Promise((resolve) => { requestAnimationFrame(resolve); });
      });
      turnToUpload = upload;
      await upload;
    }));
    if (disposed || renderer !== mine) return;
    if (reduce) showAll();
    wake();
  };

  // Without WebGL the prints simply lie on the table.
  const goPlain = () => {
    renderer = null;
    panel.classList.remove('is-gl', 'is-raining');
    for (const print of prints) {
      print.emerging = print.through = false;
      print.part = null;
      print.gripAt = null;
      if (print.mode === 'pull') {
        print.mode = print.pull.after;
        raise(print);
      }
      stopCopies(print);
      print.has = { hand: false, full: false };
      print.sharp = print.fine = 0;
      if (print === held) showCopies(print);
    }
    showAll();
    prints.forEach(paint);
  };

  const onContextLost = (event) => {
    event.preventDefault();
    goPlain();
  };
  const onContextRestored = () => {
    startRenderer();
    if (!renderer) return;
    for (const print of prints) {
      if (print.img.naturalWidth) renderer.setThumb(print.index, print.img);
      stopCopies(print);
      if (print === held) showCopies(print);
      print.awake = true;
    }
    wake();
  };

  const watch = (run, options) => {
    if (!('IntersectionObserver' in window)) {
      run({ isIntersecting: true, intersectionRatio: 1 });
      return null;
    }
    const observer = new IntersectionObserver((entries) => run(entries[entries.length - 1]), options);
    observer.observe(panel);
    return observer;
  };

  const onReduceChange = () => {
    reduce = reduceQuery.matches;
    if (reduce) {
      for (const print of prints) {
        if (print.mode === 'pull') print.mode = print.pull.after;
        if (print.emerging) raise(print);
        print.emerging = print.through = false;
        print.part = null;
      }
      if (prints.every((print) => print.ready)) showAll();
    }
    wake();
  };

  const resize = new ResizeObserver(measure);
  const events = new AbortController();
  const listen = (target, type, handler, options) =>
    target.addEventListener(type, handler, { ...options, signal: events.signal });

  listen(panel, 'pointerdown', onPointerDown);
  listen(window, 'pointermove', onPointerMove, { passive: true });
  listen(window, 'pointerup', onPointerUp);
  listen(window, 'pointercancel', onPointerUp);
  listen(panel, 'touchmove', onTouchMove, { passive: false });
  listen(panel, 'wheel', onWheel, { passive: false });
  listen(panel, 'contextmenu', onContextMenu);
  listen(table, 'click', onClick);
  listen(table, 'focusin', onFocus);
  listen(window, 'keydown', onKeyDown);
  listen(window, 'resize', measure);
  listen(reduceQuery, 'change', onReduceChange);
  listen(canvas, 'webglcontextlost', onContextLost);
  listen(canvas, 'webglcontextrestored', onContextRestored);

  measure();
  startRenderer();
  stack();
  if (renderer) loadThumbs();
  else goPlain();
  prints.forEach(paint);
  panel.classList.add('is-ready');
  resize.observe(table);
  const near = watch(({ isIntersecting }) => {
    onScreen = isIntersecting;
    if (onScreen) wake();
    else {
      cancelAnimationFrame(raf);
      raf = last = 0;
    }
  }, { rootMargin: '12% 0px' });
  const seen = watch(({ intersectionRatio }) => {
    inView = intersectionRatio >= 0.45;
    maybeDrop();
  }, { threshold: [0, 0.45, 0.6] });

  return {
    putBack,
    dispose() {
      disposed = true;
      events.abort();
      resize.disconnect();
      near?.disconnect();
      seen?.disconnect();
      window.clearTimeout(gesture?.holdTimer);
      cancelAnimationFrame(raf);
      prints.forEach(stopCopies);
      renderer?.dispose();
    },
  };
}
