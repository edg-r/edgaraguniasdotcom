// The shape of one sheet of photo paper, and how sheets push on each other.
//
// Paper bends but does not stretch, so a real sheet can only roll along one
// direction at a time. Each print therefore carries two rolls: a `curl`, where
// one side or corner peels up from a hinge line, and a `bow`, an even curve
// across the whole sheet. Both follow the paper's own length, so a lifted
// corner also draws in, the way it does in the hand.
//
// Lengths in this file are shares of the print's long side. Local x runs right
// and y runs down the upright print; z rises from the table to the viewer.

export const CARD_RATIO = 0.6867; // short side of the paper over its long side
export const GRID = [28, 20]; // cells along the long and the short side
const SHADOW_GRID = [20, 15];
const CURVE_STEPS = 24;

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

export function createSheet(portrait) {
  const w = portrait ? CARD_RATIO : 1;
  const h = portrait ? 1 : CARD_RATIO;
  const cells = portrait ? [GRID[1], GRID[0]] : GRID;
  const shadowCells = portrait ? [SHADOW_GRID[1], SHADOW_GRID[0]] : SHADOW_GRID;
  return {
    halfW: w / 2,
    halfH: h / 2,
    cells,
    shadowCells,
    // curl: angle at the tip, its speed, direction, and length from hinge to tip
    curl: 0,
    curlSpeed: 0,
    curlX: 1,
    curlY: 0,
    reach: 0.6,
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

// The paper leaves the table gradually and straightens again toward its tip,
// like a strip lifted by its end.
const ramp = (t) => t * t * (3 - 2 * t);

// Call once whenever the pose or the bend changes, before using `surface`.
export function shapeSheet(sheet, now) {
  const { curveX, curveZ, turn } = sheet;
  const step = sheet.reach / CURVE_STEPS;
  for (let i = 1; i <= CURVE_STEPS; i += 1) {
    const angle = sheet.curl * ramp((i - 0.5) / CURVE_STEPS);
    curveX[i] = curveX[i - 1] + Math.cos(angle) * step;
    curveZ[i] = curveZ[i - 1] + Math.sin(angle) * step;
  }
  sheet.hinge = extent(sheet, sheet.curlX, sheet.curlY) - sheet.reach;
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

  if (sheet.curl > 0.0005) {
    const along = u * sheet.curlX + v * sheet.curlY - sheet.hinge;
    if (along > 0) {
      const t = along / sheet.reach;
      let shift;
      let angle;
      if (t < 1) {
        const f = t * CURVE_STEPS;
        const i = f | 0;
        const k = f - i;
        shift = sheet.curveX[i] + (sheet.curveX[i + 1] - sheet.curveX[i]) * k - along;
        z = sheet.curveZ[i] + (sheet.curveZ[i + 1] - sheet.curveZ[i]) * k;
        angle = sheet.curl * ramp(t);
      } else {
        angle = sheet.curl;
        const over = along - sheet.reach;
        shift = sheet.curveX[CURVE_STEPS] + over * Math.cos(angle) - along;
        z = sheet.curveZ[CURVE_STEPS] + over * Math.sin(angle);
      }
      x += sheet.curlX * shift;
      y += sheet.curlY * shift;
      const s = Math.sin(angle);
      slopeX = s * sheet.curlX;
      slopeY = s * sheet.curlY;
      rise = Math.cos(angle);
    }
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
  const length = Math.hypot(slopeX, slopeY, rise) || 1;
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
      // The margin spreads flat from the edge of the paper, however it curls.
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
  const a = (-print.now.r * Math.PI) / 180;
  const dx = (x - print.now.x) / length;
  const dy = (y - print.now.y) / length;
  out[0] = dx * Math.cos(a) - dy * Math.sin(a);
  out[1] = dx * Math.sin(a) + dy * Math.cos(a);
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

// Contact ------------------------------------------------------------------

// Height of a print's paper above a point on the table, or 0 where it is not.
export function heightAt(print, length, unit, x, y) {
  const { sheet, now } = print;
  toLocal(print, length, x, y, local);
  const [u, v] = local;
  if (Math.abs(u) > sheet.halfW || Math.abs(v) > sheet.halfH) return 0;
  let z = 0;
  if (sheet.curl > 0.002) {
    const along = u * sheet.curlX + v * sheet.curlY - sheet.hinge;
    if (along > 0) {
      const f = Math.min(0.9999, along / sheet.reach) * CURVE_STEPS;
      const i = f | 0;
      z += sheet.curveZ[i] + (sheet.curveZ[i + 1] - sheet.curveZ[i]) * (f - i);
    }
  }
  const rad = Math.PI / 180;
  z += v * Math.sin(now.rx * rad) - u * Math.sin(now.ry * rad);
  return Math.max(0, z * length + now.l * unit);
}

const SAMPLES = [15, 11];
const points = new Float64Array(SAMPLES[0] * SAMPLES[1] * 3);

// What the raised prints below do to the sheet lying on them: which way it has
// to peel, from where, and how far, so that it clears everything under it.
export function contact(print, lowers, length, unit) {
  const { sheet, now } = print;
  const angle = (now.r * Math.PI) / 180;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const along = sheet.halfW > sheet.halfH ? SAMPLES : [SAMPLES[1], SAMPLES[0]];
  let count = 0;
  let weight = 0;
  let sumX = 0;
  let sumY = 0;
  let highest = 0;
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
      highest = Math.max(highest, height);
    }
  }
  if (!count) return null;

  const centerX = sumX / weight;
  const centerY = sumY / weight;
  const offset = Math.hypot(centerX, centerY);
  const x = offset > 0.001 ? centerX / offset : sheet.curlX;
  const y = offset > 0.001 ? centerY / offset : sheet.curlY;
  const half = extent(sheet, x, y);
  // Pushed near its middle a sheet has no side to peel: it rides up whole.
  const middle = clamp(1 - offset / (half * 0.42), 0, 1);

  let nearest = half;
  for (let i = 0; i < count; i += 1) {
    nearest = Math.min(nearest, points[i * 3] * x + points[i * 3 + 1] * y);
  }
  const reach = clamp(half - nearest + 0.36, 0.5, half * 2);
  let curl = 0;
  for (let i = 0; i < count; i += 1) {
    const t = (points[i * 3] * x + points[i * 3 + 1] * y - half + reach) / reach;
    if (t < 0.34) continue;
    curl = Math.max(curl, points[i * 3 + 2] / (reach * (t * t * t - (t * t * t * t) / 2)));
  }
  return {
    x,
    y,
    reach,
    curl: Math.min(1.05, curl) * (1 - middle * 0.75),
    middle,
    highest,
    share: count / (SAMPLES[0] * SAMPLES[1]),
    centerX,
    centerY,
  };
}
