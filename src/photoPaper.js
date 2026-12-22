// The shape of one sheet of photo paper, and how sheets push on each other.
//
// Photo paper is stiff. Lifted on one side, a print tips up almost as a board
// would, hinged on its far edge, with only a slight, broad bend across it: that
// is the `tip`. A `bow` is an even curve across the whole sheet, for the little
// it gives when it is moved fast. Neither stretches the paper.
//
// Lengths in this file are shares of the print's long side. Local x runs right
// and y runs down the upright print; z rises from the table to the viewer.

export const CARD_RATIO = 0.6867; // short side of the paper over its long side
export const GRID = [28, 20]; // cells along the long and the short side
const SHADOW_GRID = [20, 15];
const CURVE_STEPS = 24;
const GIVE = 0.75; // share of a tip that is bend; the rest is the sheet leaning
export const MAX_TIP = 0.42; // steepest a lying print is propped up, in radians

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

// `paper` is its width and height, where it is not the paper of the photo table. The
// lengths of all prints on one surface are shares of the same one, `size.print`.
export function createSheet(portrait, paper) {
  const [w, h] = paper ?? (portrait ? [CARD_RATIO, 1] : [1, CARD_RATIO]);
  const cells = portrait ? [GRID[1], GRID[0]] : GRID;
  const shadowCells = portrait ? [SHADOW_GRID[1], SHADOW_GRID[0]] : SHADOW_GRID;
  return {
    halfW: w / 2,
    halfH: h / 2,
    cells,
    shadowCells,
    // tip: angle at the raised side, the direction of that side from the
    // center, and how fast the two together change, as a vector
    tip: 0,
    tipX: 1,
    tipY: 0,
    tipVX: 0,
    tipVY: 0,
    // bow: angle at the edge (up is positive), its speed, and direction
    bow: 0,
    bowSpeed: 0,
    bowX: 1,
    bowY: 0,
    turn: new Float64Array(9),
    curveX: new Float64Array(CURVE_STEPS + 1),
    curveZ: new Float64Array(CURVE_STEPS + 1),
    mesh: new Float32Array((cells[0] + 1) * (cells[1] + 1) * 6),
    shadow: new Float32Array((shadowCells[0] + 1) * (shadowCells[1] + 1) * 6),
    top: 0,
  };
}

// How far the sheet extends from its center in a direction.
export const extent = (sheet, x, y) => Math.abs(x) * sheet.halfW + Math.abs(y) * sheet.halfH;

// Slope of a tipped sheet from its hinge (0) to its raised side (1), and the
// height that adds up to, both for a tip of 1.
const slope = (t) => 1 - GIVE + GIVE * t * t;
const climb = (t) => (1 - GIVE) * t + (GIVE * t * t * t) / 3;

// Call once whenever the pose or the bend changes, before using `surface`.
export function shapeSheet(sheet, now) {
  const { curveX, curveZ, turn } = sheet;
  // Hinged on the edge or corner opposite the raised one. As the tip passes
  // through flat it can change sides without a jump.
  sheet.hinge = -extent(sheet, sheet.tipX, sheet.tipY);
  sheet.span = -2 * sheet.hinge;
  const step = sheet.span / CURVE_STEPS;
  // Lying flat, square to the table: the mesh is then plain arithmetic.
  sheet.level = sheet.tip <= 0.0005 && Math.abs(sheet.bow) <= 0.0005 && !now.rx && !now.ry;
  for (let i = 1; i <= CURVE_STEPS && !sheet.level; i += 1) {
    const angle = sheet.tip * slope((i - 0.5) / CURVE_STEPS);
    curveX[i] = curveX[i - 1] + Math.cos(angle) * step;
    curveZ[i] = curveZ[i - 1] + Math.sin(angle) * step;
  }
  sheet.bowHalf = extent(sheet, sheet.bowX, sheet.bowY);

  // The same order as the CSS it mirrors: rotateZ rotateX rotateY.
  const rad = Math.PI / 180;
  const cz = Math.cos(now.r * rad);
  const sz = Math.sin(now.r * rad);
  const cx = Math.cos(now.rx * rad);
  const sx = Math.sin(now.rx * rad);
  const cy = Math.cos(now.ry * rad);
  const sy = Math.sin(now.ry * rad);
  turn[0] = cz * cy - sz * sx * sy;
  turn[1] = -sz * cx;
  turn[2] = cz * sy + sz * sx * cy;
  turn[3] = sz * cy + cz * sx * sy;
  turn[4] = cz * cx;
  turn[5] = sz * sy - cz * sx * cy;
  turn[6] = -cx * sy;
  turn[7] = sx;
  turn[8] = cx * cy;
}

const at = new Float64Array(6);

// Where a point of the paper is, relative to the print's center, and which way
// the paper faces there.
export function surface(sheet, u, v) {
  let x = u;
  let y = v;
  let z = 0;
  let slopeX = 0;
  let slopeY = 0;
  let rise = 1;

  if (sheet.tip > 0.0005) {
    const along = u * sheet.tipX + v * sheet.tipY - sheet.hinge;
    const t = clamp(along / sheet.span, 0, 1);
    const i = Math.min(CURVE_STEPS - 1, (t * CURVE_STEPS) | 0);
    const k = t * CURVE_STEPS - i;
    const shift = sheet.curveX[i] + (sheet.curveX[i + 1] - sheet.curveX[i]) * k - along;
    z = sheet.curveZ[i] + (sheet.curveZ[i + 1] - sheet.curveZ[i]) * k;
    x += sheet.tipX * shift;
    y += sheet.tipY * shift;
    const angle = sheet.tip * slope(t);
    const s = Math.sin(angle);
    slopeX = s * sheet.tipX;
    slopeY = s * sheet.tipY;
    rise = Math.cos(angle);
  }

  if (Math.abs(sheet.bow) > 0.0005) {
    const along = u * sheet.bowX + v * sheet.bowY;
    const radius = sheet.bowHalf / sheet.bow;
    const angle = clamp(along / radius, -1.5, 1.5);
    const shift = radius * Math.sin(angle) - along;
    // Rest on the lowest line of the curve: the middle, or both edges.
    z += radius * (1 - Math.cos(angle)) - (sheet.bow < 0 ? radius * (1 - Math.cos(sheet.bow)) : 0);
    x += sheet.bowX * shift;
    y += sheet.bowY * shift;
    const s = Math.sin(angle);
    slopeX += s * sheet.bowX;
    slopeY += s * sheet.bowY;
    rise *= Math.cos(angle);
  }

  const m = sheet.turn;
  const length = Math.sqrt(slopeX * slopeX + slopeY * slopeY + rise * rise) || 1;
  const nx = -slopeX / length;
  const ny = -slopeY / length;
  const nz = rise / length;
  at[0] = m[0] * x + m[1] * y + m[2] * z;
  at[1] = m[3] * x + m[4] * y + m[5] * z;
  at[2] = m[6] * x + m[7] * y + m[8] * z;
  at[3] = m[0] * nx + m[1] * ny + m[2] * nz;
  at[4] = m[3] * nx + m[4] * ny + m[5] * nz;
  at[5] = m[6] * nx + m[7] * ny + m[8] * nz;
  return at;
}

// Vertices in table pixels: x, y, z, then the normal.
export function buildMesh(sheet, x, y, length, lift) {
  const { mesh, cells, halfW, halfH } = sheet;
  let o = 0;
  let top = 0;
  if (sheet.level) {
    const [c, , , s] = sheet.turn;
    for (let j = 0; j <= cells[1]; j += 1) {
      const v = ((j / cells[1]) * 2 * halfH - halfH) * length;
      for (let i = 0; i <= cells[0]; i += 1) {
        const u = ((i / cells[0]) * 2 * halfW - halfW) * length;
        mesh[o] = x + c * u - s * v;
        mesh[o + 1] = y + s * u + c * v;
        mesh[o + 2] = lift;
        mesh[o + 3] = mesh[o + 4] = 0;
        mesh[o + 5] = 1;
        o += 6;
      }
    }
    sheet.top = Math.max(0, lift);
    return;
  }
  for (let j = 0; j <= cells[1]; j += 1) {
    const v = (j / cells[1]) * 2 * halfH - halfH;
    for (let i = 0; i <= cells[0]; i += 1) {
      const p = surface(sheet, (i / cells[0]) * 2 * halfW - halfW, v);
      mesh[o] = x + p[0] * length;
      mesh[o + 1] = y + p[1] * length;
      mesh[o + 2] = lift + p[2] * length;
      mesh[o + 3] = p[3];
      mesh[o + 4] = p[4];
      mesh[o + 5] = p[5];
      if (mesh[o + 2] > top) top = mesh[o + 2];
      o += 6;
    }
  }
  sheet.top = top;
}

// The shadow is the same surface with a margin for its soft edge, laid on
// whatever is below. Vertices: x, y, height of the ground, the point on the
// paper, and the gap between paper and ground.
export function buildShadow(sheet, x, y, length, lift, groundAt) {
  const { shadow, shadowCells, halfW, halfH } = sheet;
  // Twice the widest blur in the shadow shader, where it has faded to nothing.
  const margin = (44 + Math.min(sheet.top, 140) * 1.15) / length;
  const { turn } = sheet;
  const flat = Math.hypot(turn[1], turn[4]) || 1;
  const c = turn[4] / flat;
  const s = -turn[1] / flat;
  let o = 0;
  for (let j = 0; j <= shadowCells[1]; j += 1) {
    const v = ((j / shadowCells[1]) * 2 - 1) * (halfH + margin);
    const edgeV = clamp(v, -halfH, halfH);
    for (let i = 0; i <= shadowCells[0]; i += 1) {
      const u = ((i / shadowCells[0]) * 2 - 1) * (halfW + margin);
      const edgeU = clamp(u, -halfW, halfW);
      if (sheet.level && !groundAt) {
        shadow[o] = x + (u * c - v * s) * length;
        shadow[o + 1] = y + (u * s + v * c) * length;
        shadow[o + 2] = 0;
        shadow[o + 3] = u;
        shadow[o + 4] = v;
        shadow[o + 5] = Math.max(0, lift);
        o += 6;
        continue;
      }
      // The margin spreads flat from the edge of the paper, however it bends.
      const p = surface(sheet, edgeU, edgeV);
      const px = x + (p[0] + (u - edgeU) * c - (v - edgeV) * s) * length;
      const py = y + (p[1] + (u - edgeU) * s + (v - edgeV) * c) * length;
      const ground = groundAt ? groundAt(px, py) : 0;
      shadow[o] = px;
      shadow[o + 1] = py;
      shadow[o + 2] = ground;
      shadow[o + 3] = u;
      shadow[o + 4] = v;
      shadow[o + 5] = Math.max(0, lift + p[2] * length - ground);
      o += 6;
    }
  }
}

// Is a point on screen over this print, bent as it is? `project` turns a mesh
// vertex into table pixels as seen by the viewer.
const corners = new Float64Array(8);
export function meshContains(sheet, x, y, project) {
  const { mesh, cells } = sheet;
  const row = (cells[0] + 1) * 6;
  const inside = (a, b, c) => {
    const side = (p, q) =>
      (corners[q] - corners[p]) * (y - corners[p + 1]) -
      (corners[q + 1] - corners[p + 1]) * (x - corners[p]);
    const one = side(a, b);
    const two = side(b, c);
    const three = side(c, a);
    return (one >= 0 && two >= 0 && three >= 0) || (one <= 0 && two <= 0 && three <= 0);
  };
  for (let j = 0; j < cells[1]; j += 1) {
    for (let i = 0; i < cells[0]; i += 1) {
      const o = j * row + i * 6;
      project(mesh, o, corners, 0);
      project(mesh, o + 6, corners, 2);
      project(mesh, o + row + 6, corners, 4);
      project(mesh, o + row, corners, 6);
      if (inside(0, 2, 4) || inside(0, 4, 6)) return true;
    }
  }
  return false;
}

// Flat footprints ----------------------------------------------------------

const toLocal = (print, length, x, y, out) => {
  // Asked for thousands of points a frame, at one angle.
  const { sheet, now } = print;
  if (sheet.localTurn !== now.r) {
    const a = (-now.r * Math.PI) / 180;
    sheet.localTurn = now.r;
    sheet.localC = Math.cos(a);
    sheet.localS = Math.sin(a);
  }
  const dx = (x - now.x) / length;
  const dy = (y - now.y) / length;
  out[0] = dx * sheet.localC - dy * sheet.localS;
  out[1] = dx * sheet.localS + dy * sheet.localC;
  return out;
};

const local = [0, 0];

export function footprintContains(print, length, x, y) {
  toLocal(print, length, x, y, local);
  return Math.abs(local[0]) <= print.sheet.halfW && Math.abs(local[1]) <= print.sheet.halfH;
}

// Do two prints overlap by more than `slack` pixels, once both lie flat?
export function overlaps(a, b, length, slack = 4, dx = 0, dy = 0) {
  const ax = (a.now.r * Math.PI) / 180;
  const bx = (b.now.r * Math.PI) / 180;
  const x = b.now.x - a.now.x - dx;
  const y = b.now.y - a.now.y - dy;
  for (const angle of [ax, ax + Math.PI / 2, bx, bx + Math.PI / 2]) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const half = (print, turn) =>
      extent(print.sheet, Math.cos(angle - turn), Math.sin(angle - turn)) * length;
    if (Math.abs(x * c + y * s) > half(a, ax) + half(b, bx) - slack) return false;
  }
  return true;
}

// The direction, on the table, in which `a` is most nearly clear of `b`.
export function sideOf(a, b) {
  const ax = (a.now.r * Math.PI) / 180;
  const bx = (b.now.r * Math.PI) / 180;
  const x = a.now.x - b.now.x;
  const y = a.now.y - b.now.y;
  let best = null;
  for (const angle of [ax, ax + Math.PI / 2, bx, bx + Math.PI / 2]) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const along = x * c + y * s;
    const share = Math.abs(along) /
      (extent(a.sheet, Math.cos(angle - ax), Math.sin(angle - ax)) +
        extent(b.sheet, Math.cos(angle - bx), Math.sin(angle - bx)));
    if (!best || share > best.share) best = { share, x: c * Math.sign(along), y: s * Math.sign(along) };
  }
  return best;
}

// Contact ------------------------------------------------------------------

// The raised prints under a sheet, made ready for the many points `groundUnder` is
// asked for: turned once, and with a circle round each to leave out what is far.
export function readyGround(lowers, length, unit) {
  const rad = Math.PI / 180;
  return lowers.map(({ sheet, now }) => {
    const a = -now.r * rad;
    const reach = Math.sqrt(sheet.halfW * sheet.halfW + sheet.halfH * sheet.halfH) * length;
    return {
      sheet, x: now.x, y: now.y, c: Math.cos(a) / length, s: Math.sin(a) / length,
      reach, tilted: Boolean(now.rx || now.ry), sx: Math.sin(now.rx * rad), sy: Math.sin(now.ry * rad),
      lift: now.l * unit,
    };
  });
}

// Height of the paper a shadow falls on, averaged over a small patch so the
// shadow slides over the edges of raised prints instead of breaking on them.
export function groundUnder(ready, length, patch, x, y) {
  let h0 = 0, h1 = 0, h2 = 0, h3 = 0, h4 = 0;
  for (let n = 0; n < ready.length; n += 1) {
    const g = ready[n];
    const dx = x - g.x;
    const dy = y - g.y;
    const far = g.reach + patch;
    if (dx * dx + dy * dy > far * far) continue;
    h0 = Math.max(h0, over(g, length, dx, dy));
    h1 = Math.max(h1, over(g, length, dx + patch, dy));
    h2 = Math.max(h2, over(g, length, dx - patch, dy));
    h3 = Math.max(h3, over(g, length, dx, dy + patch));
    h4 = Math.max(h4, over(g, length, dx, dy - patch));
  }
  return (h0 + h1 + h2 + h3 + h4) / 5;
}

function over(g, length, dx, dy) {
  const { sheet } = g;
  const u = dx * g.c - dy * g.s;
  const v = dx * g.s + dy * g.c;
  if (u > sheet.halfW || u < -sheet.halfW || v > sheet.halfH || v < -sheet.halfH) return 0;
  let z = 0;
  if (sheet.tip > 0.002) {
    const f = clamp((u * sheet.tipX + v * sheet.tipY - sheet.hinge) / sheet.span, 0, 0.9999) * CURVE_STEPS;
    const i = f | 0;
    z = sheet.curveZ[i] + (sheet.curveZ[i + 1] - sheet.curveZ[i]) * (f - i);
  }
  if (g.tilted) z += v * g.sx - u * g.sy;
  return Math.max(0, z * length + g.lift);
}

// Height of a print's paper above a point on the table, or 0 where it is not.
export function heightAt(print, length, unit, x, y) {
  const { sheet, now } = print;
  toLocal(print, length, x, y, local);
  const [u, v] = local;
  if (Math.abs(u) > sheet.halfW || Math.abs(v) > sheet.halfH) return 0;
  let z = 0;
  if (sheet.tip > 0.002) {
    const along = u * sheet.tipX + v * sheet.tipY - sheet.hinge;
    const f = clamp(along / sheet.span, 0, 0.9999) * CURVE_STEPS;
    const i = f | 0;
    z += sheet.curveZ[i] + (sheet.curveZ[i + 1] - sheet.curveZ[i]) * (f - i);
  }
  if (now.rx || now.ry) {
    const rad = Math.PI / 180;
    z += v * Math.sin(now.rx * rad) - u * Math.sin(now.ry * rad);
  }
  return Math.max(0, z * length + now.l * unit);
}

const SAMPLES = [15, 11];
const points = new Float64Array(SAMPLES[0] * SAMPLES[1] * 3);
let count = 0;

// What the raised prints below do to the sheet lying on them: which side of it
// they push up, and how far it has to tip to lie over them.
export function contact(print, lowers, length, unit) {
  const { sheet, now } = print;
  const angle = (now.r * Math.PI) / 180;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const along = sheet.halfW > sheet.halfH ? SAMPLES : [SAMPLES[1], SAMPLES[0]];
  let weight = 0;
  let sumX = 0;
  let sumY = 0;
  count = 0;
  for (let j = 0; j < along[1]; j += 1) {
    const v = ((j / (along[1] - 1)) * 2 - 1) * sheet.halfH * 0.98;
    for (let i = 0; i < along[0]; i += 1) {
      const u = ((i / (along[0] - 1)) * 2 - 1) * sheet.halfW * 0.98;
      const x = now.x + (u * c - v * s) * length;
      const y = now.y + (u * s + v * c) * length;
      let height = 0;
      for (const lower of lowers) height = Math.max(height, heightAt(lower, length, unit, x, y));
      if (height < 0.6) continue;
      points[count * 3] = u;
      points[count * 3 + 1] = v;
      points[count * 3 + 2] = height / length;
      count += 1;
      weight += height;
      sumX += u * height;
      sumY += v * height;
    }
  }
  if (!count) return null;

  const centerX = sumX / weight;
  const centerY = sumY / weight;
  const offset = Math.hypot(centerX, centerY);
  const x = offset > 0.001 ? centerX / offset : sheet.tipX;
  const y = offset > 0.001 ? centerY / offset : sheet.tipY;
  const half = extent(sheet, x, y);
  // Pushed near its middle a sheet has no side to tip toward: it rides up whole.
  const middle = clamp(1 - offset / (half * 0.42), 0, 1);

  let tip = 0;
  for (let i = 0; i < count; i += 1) {
    const t = (points[i * 3] * x + points[i * 3 + 1] * y + half) / (2 * half);
    if (t > 0.3) tip = Math.max(tip, points[i * 3 + 2] / (2 * half * climb(t)));
  }
  return {
    x,
    y,
    tip: Math.min(MAX_TIP, tip * 1.05) * (1 - middle),
    middle,
    share: count / (SAMPLES[0] * SAMPLES[1]),
    centerX,
    centerY,
  };
}

// A board has to clear everything under it. What tipping alone does not clear,
// after the last `contact`, the whole sheet has to be lifted by.
export function clearance(sheet, x, y, tip) {
  const half = extent(sheet, x, y);
  let lift = 0;
  for (let i = 0; i < count; i += 1) {
    const t = clamp((points[i * 3] * x + points[i * 3 + 1] * y + half) / (2 * half), 0, 1);
    lift = Math.max(lift, points[i * 3 + 2] - 2 * half * climb(t) * tip);
  }
  return lift;
}
