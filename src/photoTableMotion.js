// Motion for the photo table. Every print is a small body with a position, an
// angle, a height above the table and a tilt, each a value with a velocity.
// One loop springs those values toward wherever the print should be and writes
// the transforms. Nothing plays a fixed animation, so any movement can be
// interrupted from exactly where it is.
//
//   table: resting, or sliding to rest at (tx, ty, tr)
//   drag:  hanging from the pointer by the point where it was grabbed
//   held:  up at the viewer's face, facing them

const CARD_RATIO = 0.6867; // short side of the paper over its long side
const LIFT_SCALE = 0.055; // how much nearer a print looks per unit of lift
const DROP_HEIGHT = 9;
const DROP_EVERY = 115;
const GLIDE = 8; // how quickly a released print stops, per second
const MAX_SPEED = 1500;
const MAX_REST_ANGLE = 14;
const HOLD_MS = 190; // a finger resting this long lifts the print
const DIM_Z = 1000;

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const mix = (from, to, amount) => from + (to - from) * amount;
const soften = (value, limit) => limit * Math.tanh(value / limit);
const radians = (degrees) => (degrees * Math.PI) / 180;

// A fresh angle that is never quite straight and never far from upright.
const looseAngle = () => (Math.random() < 0.5 ? -1 : 1) * (2 + Math.random() * 6);

export function createPhotoTable(panel, data, onHeld) {
  const table = panel.querySelector('.photo-table');
  const dim = panel.querySelector('.table-dim');
  const putBackButton = panel.querySelector('.table-put-back');
  const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reduce = reduceQuery.matches;
  const tallQuery = window.matchMedia('(max-aspect-ratio: 1/1)');

  const prints = Array.from(table.children, (el, i) => ({
    el,
    data: data[i],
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
    waiting: !reduce,
    falling: false,
    landing: false,
    awake: true,
    big: false,
  }));
  const pile = [...prints];

  const size = { w: 0, h: 0, left: 0, top: 0, print: 0, tall: false, viewW: 0, viewH: 0 };
  let held = null;
  let gesture = null;
  let turn = { rx: 0, ry: 0, r: 0 };
  let lean = { rx: 0, ry: 0 };
  let onScreen = false;
  let raf = 0;
  let last = 0;
  let dropTimer = 0;
  let dropped = false;
  let ignoreClickUntil = 0;

  // Geometry ---------------------------------------------------------------

  // Half the space the print covers once turned.
  const halfBox = (print, angle) => {
    const w = (print.portrait ? CARD_RATIO : 1) * size.print;
    const h = (print.portrait ? 1 : CARD_RATIO) * size.print;
    const c = Math.abs(Math.cos(radians(angle)));
    const s = Math.abs(Math.sin(radians(angle)));
    return { w: (w * c + h * s) / 2, h: (w * s + h * c) / 2 };
  };

  // A print may hang off the sides a little, but always with plenty left to
  // grab, and never over the heading.
  const setRest = (print, x, y, angle) => {
    print.tr = clamp(angle, -MAX_REST_ANGLE, MAX_REST_ANGLE);
    const half = halfBox(print, print.tr);
    print.tx = clamp(x, half.w * 0.5, size.w - half.w * 0.5);
    print.ty = clamp(y, Math.min(half.h, size.h / 2), size.h - half.h * 0.5);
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
    size.tall = tallQuery.matches;
    // The contact shadow always keeps the print's size on the table.
    size.print = Math.max(prints[0].contact.offsetWidth, prints[0].contact.offsetHeight);

    for (const print of prints) {
      if (!print.moved) {
        const [x, y, r] = size.tall ? print.data.tall : print.data.wide;
        setRest(print, (x / 100) * size.w, (y / 100) * size.h, r);
      } else {
        setRest(print, (print.tx / old.w) * size.w, (print.ty / old.h) * size.h, print.tr);
      }
      if (print.big) setBig(print, true);
      if (print.mode === 'table' && !print.falling && print.now.p < 0.01) {
        Object.assign(print.now, { x: print.tx, y: print.ty, r: print.tr });
        Object.assign(print.speed, { x: 0, y: 0, r: 0 });
      }
      print.awake = true;
    }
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
      const inAir = print === held || print.now.p > 0.015;
      const z = String(i + 1 + (inAir ? DIM_Z : 0));
      if (print.z !== z) {
        print.z = z;
        print.el.style.zIndex = z;
      }
    });
  };

  const raise = (print) => {
    pile.splice(pile.indexOf(print), 1);
    pile.push(print);
    stack();
  };

  // A landing print pushes a little air under its neighbors.
  const ruffle = (print, strength, shift) => {
    if (reduce) return;
    for (const other of prints) {
      if (other === print || other.mode !== 'table' || other.waiting || other.falling) continue;
      const dx = other.now.x - print.now.x;
      const dy = other.now.y - print.now.y;
      const distance = Math.hypot(dx, dy) || 1;
      const near = 1 - distance / (size.print * 0.95);
      if (near <= 0) continue;
      const push = near * strength;
      other.speed.x += (dx / distance) * push;
      other.speed.y += (dy / distance) * push;
      other.speed.r += (dx > 0 ? 1 : -1) * push * 0.14;
      if (shift) {
        setRest(
          other,
          other.tx + (dx / distance) * push * 0.07,
          other.ty + (dy / distance) * push * 0.07,
          other.tr + (dx > 0 ? 1 : -1) * push * 0.008,
        );
      }
      other.awake = true;
    }
  };

  // Moving between states --------------------------------------------------

  const announce = () => {
    panel.classList.toggle('is-holding', Boolean(held));
    onHeld(held?.data.id ?? null);
  };

  const showFull = (print) => {
    if (print.fullImage) return;
    const image = new Image();
    print.fullImage = image;
    image.alt = '';
    image.draggable = false;
    image.decoding = 'sync';
    image.src = `/images/gallery/${print.data.id}.webp`;
    const ready = () => {
      if (print.fullImage !== image) return;
      image.ready = true;
      print.awake = true;
      wake();
    };
    image.decode().then(ready, () => {
      if (print.fullImage === image) print.fullImage = null;
    });
  };

  const pickUp = (print, from) => {
    if (held) return;
    held = print;
    print.mode = 'held';
    print.back = from ?? { x: print.tx, y: print.ty, r: print.tr };
    print.falling = false;
    print.landing = false;
    print.moved = true;
    print.pickedAt = performance.now();
    turn = { rx: 0, ry: 0, r: 0 };
    lean = { rx: 0, ry: 0 };
    if (!print.big) setBig(print, true);
    paint(print);
    raise(print);
    showFull(print);
    print.awake = true;
    print.card.focus({ preventScroll: true });
    announce();
    wake();
  };

  const letGo = (print) => {
    held = null;
    print.mode = 'table';
    print.landing = true;
    print.awake = true;
    announce();
    wake();
  };

  const putBack = () => {
    if (!held) return;
    const print = held;
    if (gesture?.print === print) gesture = null;
    setRest(print, print.back.x, print.back.y, print.back.r);
    letGo(print);
    print.card.focus({ preventScroll: true });
  };

  // Pointer ----------------------------------------------------------------

  const grab = (print, point) => {
    const { now } = print;
    const scale = visualLength(print) / size.print;
    const a = radians(-now.r);
    const dx = (point.x - now.x) / scale;
    const dy = (point.y - now.y) / scale;
    gesture.gx = dx * Math.cos(a) - dy * Math.sin(a);
    gesture.gy = dx * Math.sin(a) + dy * Math.cos(a);
    gesture.point = point;
    gesture.dragging = true;
    print.mode = 'drag';
    print.falling = false;
    print.moved = true;
    print.awake = true;
    print.tr = clamp(now.r, -MAX_REST_ANGLE, MAX_REST_ANGLE);
    raise(print);
    panel.classList.add('is-dragging');
    wake();
  };

  // From the print's center to the point where it is being held.
  const grip = (print) => {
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
      setRest(print, gesture.point.x, gesture.point.y, print.tr);
    } else if (glide) {
      setRest(print, x + speed.x / GLIDE, y + speed.y / GLIDE, now.r + speed.r / 14);
    } else {
      setRest(print, x, y, now.r);
    }
    print.mode = 'table';
    print.landing = true;
    print.awake = true;
    wake();
  };

  const endGesture = () => {
    if (!gesture) return;
    window.clearTimeout(gesture.holdTimer);
    gesture = null;
    panel.classList.remove('is-dragging', 'is-turning');
  };

  const onPointerDown = (event) => {
    panel.classList.add('by-pointer');
    if (gesture || event.button !== 0 || event.ctrlKey) return;
    if (held && event.target.closest('.table-put-back')) return;
    const point = toTable(event);
    const base = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      travel: 0,
      point,
    };

    if (held) {
      if (held.card.contains(event.target)) {
        // On the print: turn it in the hand.
        gesture = { ...base, kind: 'turn', print: held, from: { ...turn } };
        held.card.setPointerCapture(event.pointerId);
        panel.classList.add('is-turning');
      } else {
        // On the table: the print comes down to the pointer at once, and
        // stays with it until it is let go. A click drops it on the spot; a
        // press and drag carries it.
        const print = held;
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

    const card = event.target.closest('.print-card');
    const print = card && prints.find((item) => item.card === card);
    if (!print || print.waiting) return;
    gesture = {
      ...base,
      kind: 'move',
      print,
      touch: event.pointerType === 'touch',
      from: { x: print.tx, y: print.ty, r: print.tr },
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
      card.setPointerCapture(event.pointerId);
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
    const { print, kind, travel, touch, dragging, heldDown, from } = gesture;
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
      pickUp(print, from);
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
    print.moved = true;
    if (print !== pile[pile.length - 1]) raise(print);
    setRest(print, print.tx + arrow[0] * step, print.ty + arrow[1] * step, print.tr);
    if (!reduce) print.speed.l = 7;
    print.awake = true;
    wake();
  };

  // A print reached with the keyboard comes to the top so it can be seen.
  const onFocus = (event) => {
    const print = prints.find((item) => item.card === event.target);
    if (!print || held || gesture || !print.card.matches(':focus-visible')) return;
    raise(print);
    if (!reduce) print.speed.l = 7;
    print.awake = true;
    wake();
  };

  // The loop ---------------------------------------------------------------

  const visualLength = (print) =>
    mix(size.print, heldLength(print), print.now.p) * (1 + LIFT_SCALE * print.now.l);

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

    if (print.mode === 'drag') {
      const [armX, armY] = grip(print);
      // Tight to the pointer on the table, gentler while still coming down.
      const pace = mix(46, 11, clamp(now.p * 5, 0, 1));
      spring(print, 'x', gesture.point.x - armX, pace, 1, dt);
      spring(print, 'y', gesture.point.y - armY, pace, 1, dt);
      spring(print, 'p', 0, 11, 1, dt);
      spring(print, 'l', 1, 17, 0.8, dt);
      // The body trails the point it hangs from, so it swings when pulled
      // from an edge and stays straight when pulled from the middle.
      const swing = reduce ? 0 : soften((armX * speed.y - armY * speed.x) * 0.00013, 17);
      spring(print, 'r', print.tr + swing, 11, 0.55, dt);
      spring(print, 'rx', soften(-speed.y * 0.008, 9), 13, 0.8, dt);
      spring(print, 'ry', soften(speed.x * 0.008, 11), 13, 0.8, dt);
      return;
    }

    const flying = now.p > 0.04;
    spring(print, 'x', print.tx, flying ? 11 : GLIDE, 1, dt);
    spring(print, 'y', print.ty, flying ? 11 : GLIDE, 1, dt);
    spring(print, 'r', print.tr, print.falling ? 6 : 10, 0.85, dt);
    spring(print, 'rx', 0, print.falling ? 5 : 14, 0.9, dt);
    spring(print, 'ry', 0, print.falling ? 5 : 14, 0.9, dt);
    spring(print, 'p', 0, 11, 1, dt);
    if (print.falling) {
      // Paper falls against the air, so it stops speeding up.
      speed.l += (-74 - 3.6 * speed.l) * dt;
      now.l += speed.l * dt;
      if (now.l <= 0) {
        now.l = 0;
        speed.l = 0;
        print.falling = false;
        ruffle(print, 95, false);
      }
    } else {
      spring(print, 'l', 0, 19, 0.9, dt);
      if (now.l < 0) {
        now.l = 0;
        speed.l = Math.max(0, speed.l);
      }
      if (print.landing && now.p < 0.05 && now.l < 0.3) {
        print.landing = false;
        ruffle(print, 130, true);
      }
    }
  };

  const isStill = (print) => {
    if (print.mode === 'drag' || print.falling) return false;
    const { now, speed } = print;
    for (const key in speed) {
      const tiny = key === 'p' || key === 'l' ? 0.004 : 0.4;
      if (Math.abs(speed[key]) > tiny) return false;
    }
    if (print.mode === 'held') {
      const leaning = gesture?.kind === 'turn' ? 0 : 1;
      return (
        Math.abs(now.p - 1) < 0.0008 &&
        Math.abs(now.r - turn.r) < 0.03 &&
        Math.abs(now.rx - turn.rx - lean.rx * leaning) < 0.03 &&
        Math.abs(now.ry - turn.ry - lean.ry * leaning) < 0.03 &&
        !(print.fullImage?.ready && !print.fullImage.isConnected)
      );
    }
    return (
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
    if (print.big) setBig(print, false);
    if (print.fullImage) {
      print.fullImage.remove();
      print.fullImage = null;
    }
    stack();
  };

  const paint = (print) => {
    const { now } = print;
    const length = visualLength(print);
    const layout = print.big ? heldLength(print) : size.print;
    const flat = print.portrait ? [CARD_RATIO, 1] : [1, CARD_RATIO];
    const move = (w, x, y) =>
      `translate3d(${(x - (w * flat[0]) / 2).toFixed(2)}px, ${(y - (w * flat[1]) / 2).toFixed(2)}px, 0)`;

    print.card.style.transform =
      `${move(layout, now.x, now.y)} perspective(${Math.max(1200, length * 1.9).toFixed(0)}px) rotateZ(${now.r.toFixed(3)}deg) ` +
      `rotateX(${now.rx.toFixed(3)}deg) rotateY(${now.ry.toFixed(3)}deg) ` +
      `scale(${(length / layout).toFixed(5)})`;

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
    shadow(print.lifted, raised / (1 + Math.max(0, now.l - 1) * 0.28), height * 0.45, height, 0.88);

    const tilt = Math.hypot(now.rx, now.ry);
    print.sheen.style.opacity = (clamp(tilt / 26, 0, 1) * clamp(now.p * 2 + now.l * 0.3, 0, 1)).toFixed(3);
    print.sheen.style.transform =
      `translate3d(${(now.ry * 1.1).toFixed(2)}%, ${(now.rx * -1.1).toFixed(2)}%, 0)`;

    print.el.style.opacity = print.waiting
      ? '0'
      : print.falling
        ? clamp((DROP_HEIGHT - now.l) / 0.6, 0, 1).toFixed(3)
        : '';
  };

  const tick = (time) => {
    raf = 0;
    const elapsed = reduce ? 1 / 60 : Math.min(0.05, last ? (time - last) / 1000 : 1 / 60);
    last = time;
    const steps = Math.max(1, Math.ceil(elapsed * 240));
    let anyAwake = false;

    for (const print of prints) {
      if (!print.awake) continue;
      if (!print.waiting) {
        for (let i = 0; i < steps; i += 1) step(print, elapsed / steps);
      }
      // The full-size file goes on top of the thumbnail once the flight is
      // nearly over, so uploading it cannot cost the flight a frame.
      if (
        print === held &&
        print.fullImage?.ready &&
        !print.fullImage.isConnected &&
        print.now.p > 0.985
      ) {
        print.full.append(print.fullImage);
      }
      if (print.waiting || isStill(print)) settle(print);
      paint(print);
      anyAwake ||= print.awake;
    }

    const up = Math.max(...prints.map((print) => print.now.p));
    dim.style.opacity = clamp(up, 0, 1).toFixed(3);
    panel.classList.toggle('is-lifted', up > 0.001);
    if (up > 0) stack();

    if (anyAwake && onScreen) raf = requestAnimationFrame(tick);
    else last = 0;
  };

  function wake() {
    if (!raf && onScreen) raf = requestAnimationFrame(tick);
  }

  // The first drop ---------------------------------------------------------

  const dropAll = async () => {
    if (dropped) return;
    dropped = true;
    if (reduce) {
      for (const print of prints) print.waiting = false;
      return;
    }
    // Wait briefly for the pictures so blank paper does not fall.
    const loaded = prints.map(({ img }) => img.decode?.().catch(() => {}));
    await Promise.race([
      Promise.all(loaded),
      new Promise((resolve) => { window.setTimeout(resolve, 1500); }),
    ]);
    let i = 0;
    const next = () => {
      const print = prints[i];
      if (!print || !print.waiting) return;
      const side = i % 2 ? 1 : -1;
      print.waiting = false;
      print.falling = true;
      print.awake = true;
      // Each one leaves the hand from nearer the middle and turns as it falls.
      print.now.x = mix(print.tx, size.w / 2, 0.16);
      print.now.y = mix(print.ty, size.h * 0.4, 0.16) - 26;
      print.now.r = print.tr + side * (13 + (i % 4) * 4);
      print.now.rx = 16 - (i % 3) * 9;
      print.now.ry = side * (12 + (i % 3) * 5);
      print.now.l = DROP_HEIGHT;
      print.speed.l = -9;
      wake();
      i += 1;
      dropTimer = window.setTimeout(next, DROP_EVERY);
    };
    next();
  };

  // Setup ------------------------------------------------------------------

  const seen = 'IntersectionObserver' in window
    ? new IntersectionObserver(
        ([entry]) => {
          onScreen = entry.isIntersecting;
          if (onScreen) {
            wake();
            if (entry.intersectionRatio >= 0.45) dropAll();
          } else {
            cancelAnimationFrame(raf);
            raf = last = 0;
          }
        },
        { threshold: [0, 0.45] },
      )
    : null;

  const onReduceChange = () => {
    reduce = reduceQuery.matches;
    if (!reduce) return;
    for (const print of prints) {
      print.waiting = false;
      print.falling = false;
      print.awake = true;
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

  measure();
  stack();
  prints.forEach(paint);
  resize.observe(table);
  if (seen) seen.observe(panel);
  else {
    onScreen = true;
    dropAll();
  }

  return {
    putBack,
    dispose() {
      events.abort();
      resize.disconnect();
      seen?.disconnect();
      window.clearTimeout(dropTimer);
      window.clearTimeout(gesture?.holdTimer);
      cancelAnimationFrame(raf);
    },
  };
}
