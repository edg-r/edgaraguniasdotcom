// Draws the prints of the photo table, and of any other surface that has some, in
// one WebGL canvas that goes to whichever of them is on the screen. It knows nothing
// about motion: it is handed bent sheets, bottom of the pile first, and paints them in
// order, each one's shadow falling on everything already drawn. Because the pile order
// decides what covers what, sheets can press together without flickering or
// cutting through each other; depth only sorts a sheet against itself.

import { paperRelief } from './paperRelief.js';

// The matte paper of a print in the hand. Turn these two up or down together or
// alone; 0 takes that part away.
const TOOTH = 1; // relief of the paper surface
const SHEEN = 1; // soft light that crosses the paper as it is turned
const TOOTH_TILES = 7; // repeats of the relief along a print: more is finer

// Enough for a 2560 by 1440 window at two pixels to the point, so that a print in
// the hand is drawn with the screen's own pixels.
const MAX_PIXELS = 16e6;

// The picture of the prints lying still is taken again when this many more have
// come to lie still, so that it is not taken for every print that lands.
const STILL_STEP = 4;

// The longest side of a full-size photograph on the graphics card. Every file fits
// whole within the first. Phones and tablets have far less memory, and the second
// is still more than their screens can show.
const FULL_SIDE = 8192;
const FULL_SIDE_TOUCH = 4096;

// Slopes of the paper's surface: see paperRelief.js. Made in a worker, because it takes
// about 15 ms, which the page cannot spare in the middle of a scroll. If the worker
// cannot be had, the page makes them itself, a step at a time while it is idle.
const makeTooth = (n) => new Promise((resolve) => {
  let maker;
  let timer = 0;
  const here = () => {
    maker?.terminate();
    window.clearTimeout(timer);
    const making = paperRelief(n);
    const later = window.requestIdleCallback ?? ((run) => window.setTimeout(run, 30));
    const step = () => {
      const { done, value } = making.next();
      if (done) resolve(value);
      else later(step);
    };
    later(step);
  };
  try {
    maker = new Worker(new URL('./paperTooth.js', import.meta.url), { type: 'module' });
  } catch {
    here();
    return;
  }
  maker.onmessage = ({ data }) => {
    maker.terminate();
    window.clearTimeout(timer);
    resolve(data);
  };
  maker.onerror = here;
  timer = window.setTimeout(here, 8000);
  maker.postMessage(n);
});

const VIEW = `
uniform vec2 uCanvas;   // canvas size, CSS px
uniform vec2 uOrigin;   // where the table's corner is in the canvas
uniform vec3 uEye;      // the point under the eye, and its height
uniform vec2 uSlice;    // this sheet's own slice of the depth range
vec4 view(vec3 at) {
  float w = max(0.05, (uEye.z - at.z) / uEye.z);
  vec2 center = (uOrigin + uEye.xy) / uCanvas * 2.0 - 1.0;
  vec2 from = (at.xy - uEye.xy) / uCanvas * 2.0;
  float depth = uSlice.x - uSlice.y * clamp(at.z / uEye.z, -0.9, 0.9);
  vec2 clip = center * w + from;
  return vec4(clip.x, -clip.y, depth * w, w);
}`;

const SHEET_VERT = `#version 300 es
precision highp float;
layout(location=0) in vec3 aAt;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec2 aCell;
uniform vec2 uHalf;
${VIEW}
out vec3 vNormal;
out vec2 vPaper;
out vec3 vAt;
invariant gl_Position; // the depth pass must land on the same spot
void main() {
  vAt = aAt;
  vNormal = aNormal;
  vPaper = aCell * uHalf;
  gl_Position = view(aAt);
}`;

// Flat paper is shown exactly as the file has it. Only paper that faces away
// from the viewer picks up light or shade, so the photographs keep their color.
// Light is added in the room left below white, so it never burns a photograph
// or its border out.
//
// In the hand (uMatte) the surface of the paper shows too. Its relief is a small
// field of slopes fixed to the sheet, which tilt the normal: they catch the lamp
// on one side and lose it on the other, more or less as the print is turned. The
// slopes average to flat in the smaller mip levels, so the relief fades by itself
// where the screen is too coarse to show it.
const SHEET_FRAG = `#version 300 es
precision highp float;
in vec3 vNormal;
in vec2 vPaper;
in vec3 vAt;
uniform vec2 uHalf;
uniform vec2 uCrop;
uniform vec3 uEye;
uniform vec3 uRight;    // the sheet's own right and down, on the table
uniform vec3 uDown;
uniform float uMatte;   // 0 on the table, 1 in the hand
uniform sampler2D uTooth;
uniform float uLength;
uniform float uSharp;
uniform sampler2D uUnder; // the copy shown so far, and a better one coming over it
uniform sampler2D uOver;
#ifdef CUT
uniform vec2 uWay;      // toward the raised side of a print coming up through others
uniform vec2 uCut;      // the piece of it to draw: from one line to another
#endif
out vec4 color;
const vec3 LIGHT = normalize(vec3(-0.27, -0.42, 1.0));
const vec3 SHINE = normalize(vec3(-0.2, -0.3, 1.0));

// Two copies at odds in angle and size, so that no repeat can be seen.
vec2 tooth() {
  const mat2 ASKEW = mat2(0.602, 0.454, -0.454, 0.602);
  vec2 at = vPaper * float(${TOOTH_TILES});
  vec2 fine = texture(uTooth, at).rg - 0.5;
  vec2 broad = texture(uTooth, ASKEW * at + 0.37).rg - 0.5;
  return fine + broad * ASKEW;
}

// Matte paper scatters the lamp, so its sheen is a wide, dim pool. The lamp and
// the eye are both near, which is what makes the pool travel over a turning print.
float pool(vec3 n) {
  vec3 eye = normalize(uEye - vAt);
  vec3 lamp = normalize(uEye + vec3(LIGHT.xy / LIGHT.z, 0.0) * uEye.z - vAt);
  return pow(max(0.0, dot(n, normalize(eye + lamp))), 24.0);
}

void main() {
#ifdef CUT
  float along = dot(vPaper, uWay);
  if (along <= uCut.x || along > uCut.y) discard;
#endif
  vec3 n = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
  vec2 edge = uHalf - abs(vPaper);
  float rim = min(edge.x, edge.y) * uLength;
  float across = dot(vPaper / (2.0 * uHalf), vec2(0.55, 0.83)) + 0.5;
  vec3 paper = mix(vec3(0.973, 0.969, 0.953), vec3(0.922, 0.914, 0.89), across);

  vec2 photo = uHalf - 0.027;
  vec2 uv = vPaper / (2.0 * photo) * uCrop + 0.5;
  vec3 picture = texture(uUnder, uv, -0.6).rgb;
  if (uSharp > 0.0) picture = mix(picture, texture(uOver, uv, -0.6).rgb, uSharp);
  vec2 inner = photo - abs(vPaper);
  vec2 soft = max(fwidth(vPaper), vec2(1e-5));
  vec2 within = clamp(inner / soft + 0.5, 0.0, 1.0);
  vec3 base = gl_FrontFacing ? mix(paper, picture, within.x * within.y) : paper * 0.93;

  float light = max(0.0, dot(n, LIGHT)) / LIGHT.z;
  float shade = pow(clamp(light, 0.12, 1.0), 0.95);
  float extra = max(0.0, light - 1.0) * 1.6;
  float bent = 1.0 - n.z;
  float gloss = pow(max(0.0, dot(n, SHINE)), 70.0) * smoothstep(0.004, 0.05, bent);
  base *= shade;
  base += (1.0 - base) * (base * extra + gloss * 0.15 * (1.0 - uMatte));
  if (uMatte > 0.0) {
    vec2 slope = tooth() * float(${TOOTH});
    vec3 rough = normalize(n + uRight * slope.x + uDown * slope.y);
    float relief = 1.0 + uMatte * 0.21 * dot(rough - n, LIGHT);
    base *= min(relief, 1.0 / max(max(base.r, base.g), max(base.b, 0.01)));
    // Matte ink never gets fully black: a little light always comes off the surface.
    float veil = 0.012 + 0.085 * pool(rough);
    base += (1.0 - base) * veil * uMatte * float(${SHEEN});
  }
  base *= 1.0 - 0.2 * (1.0 - smoothstep(0.0, 1.1, rim));
  color = vec4(clamp(base, 0.0, 1.0), 1.0);
}`;

const DEPTH_FRAG = `#version 300 es
precision highp float;
#ifdef CUT
in vec2 vPaper;
uniform vec2 uWay;      // toward the raised side of a print coming up through others
uniform vec2 uCut;      // the piece of it to draw: from one line to another
#endif
void main() {
#ifdef CUT
  float along = dot(vPaper, uWay);
  if (along <= uCut.x || along > uCut.y) discard;
#endif
}`;

const SHADOW_VERT = `#version 300 es
precision highp float;
layout(location=0) in vec3 aAt;
layout(location=1) in vec3 aPaper;
${VIEW}
out vec3 vPaper;
void main() {
  vPaper = aPaper;
  // The slide levels off with height, or a steep sheet's shadow folds over itself.
  float gap = 170.0 * (1.0 - exp(-aPaper.z / 170.0));
  gl_Position = view(aAt + vec3(gap * vec2(0.4, 0.66), 0.0));
}`;

// The blur widens with the gap under the paper, so a raised edge throws a soft
// far shadow that tightens to a crisp line where the paper meets the table.
const SHADOW_FRAG = `#version 300 es
precision highp float;
in vec3 vPaper;
uniform vec2 uHalf;
uniform float uLength;
uniform float uStrength;
uniform vec2 uTurn;
uniform vec2 uWay;      // as for the sheet
uniform vec2 uCut;
uniform vec2 uSoft;     // half its length that way, and how softly the shadow ends
out vec4 color;
float span(float x, float h, float blur) {
  vec2 t = tanh(clamp(1.7 * vec2(x + h, x - h) / blur, -9.0, 9.0)); // large inputs overflow on some GPUs
  return 0.5 * (t.x - t.y);
}
float cover(vec2 shift, float blur) {
  shift = vec2(shift.x * uTurn.x + shift.y * uTurn.y, shift.y * uTurn.x - shift.x * uTurn.y);
  vec2 p = vPaper.xy * uLength - shift;
  vec2 h = uHalf * uLength;
  return span(p.x, h.x, blur) * span(p.y, h.y, blur);
}
#ifdef FLAT
// A print lying flat has the same three blurs all over, and each edge is far from
// the one across from it, so half the sums give the same shadow.
vec3 spans(vec3 x, float h) {
  return 0.5 + 0.5 * tanh(clamp(1.7 * (h - abs(x)) / vec3(1.8, 8.0, 21.0), -9.0, 9.0));
}
#endif
void main() {
#ifdef FLAT
  const vec3 RIGHT = vec3(0.3, 1.0, 2.0);
  const vec3 DOWN = vec3(1.0, 3.0, 7.0);
  vec2 p = vPaper.xy * uLength;
  vec2 h = uHalf * uLength;
  vec3 dark = 1.0 - vec3(0.5, 0.42, 0.26) *
    spans(p.x - RIGHT * uTurn.x - DOWN * uTurn.y, h.x) * spans(p.y - DOWN * uTurn.x + RIGHT * uTurn.y, h.y);
  float a = 1.0 - dark.x * dark.y * dark.z;
#else
  float gap = max(0.0, vPaper.z);
  float near = 0.5 * cover(vec2(0.3, 1.0), 1.8 + min(gap, 140.0) * 0.42) / (1.0 + gap * 0.05);
  float mid = 0.42 * cover(vec2(1.0, 3.0), 8.0 + min(gap, 140.0) * 0.5) / (1.0 + gap * 0.006);
  float far = 0.26 * cover(vec2(2.0, 7.0), 21.0 + min(gap, 140.0) * 0.55) / (1.0 + gap * 0.006);
  float a = 1.0 - (1.0 - near) * (1.0 - mid) * (1.0 - far);
  // A piece of a print throws its own share of the shadow.
  float along = clamp(dot(vPaper.xy, uWay), -uSoft.x, uSoft.x);
  vec2 past = smoothstep(uCut - 1.6 * uSoft.y, uCut + 0.4 * uSoft.y, vec2(along)); // dark against the line
  a *= past.x * (1.0 - past.y);
#endif
  float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  color = vec4(0.0, 0.0, 0.0, clamp(a * uStrength + grain / 255.0, 0.0, 1.0));
}`;

const FILL_VERT = `#version 300 es
void main() {
  vec2 at = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0;
  gl_Position = vec4(at, 0.0, 1.0);
}`;

// The picture of the prints that lie still, put back pixel for pixel.
const STILL_FRAG = `#version 300 es
precision highp float;
uniform highp sampler2D uStill;
out vec4 color;
void main() { color = texelFetch(uStill, ivec2(gl_FragCoord.xy), 0); }`;

const FILL_FRAG = `#version 300 es
precision mediump float;
uniform float uAlpha;
out vec4 color;
void main() { color = vec4(0.0, 0.0, 0.0, uAlpha); }`;

// Every shader the table needs, handed to the driver. Asking whether one is ready
// stops the page until it is, so `prepareRenderer` waits before anything does.
function startPrograms(gl) {
  const start = (vertex, fragment) => {
    const made = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(made, shader);
    }
    gl.linkProgram(made);
    return made;
  };
  const having = (what, source) => source.replace('\n', `\n#define ${what}\n`);
  return {
    sheet: start(SHEET_VERT, SHEET_FRAG),
    depth: start(SHEET_VERT, DEPTH_FRAG),
    // Leaving out part of a sheet is slower to draw, so only a cut one does it.
    cutSheet: start(SHEET_VERT, having('CUT', SHEET_FRAG)),
    cutDepth: start(SHEET_VERT, having('CUT', DEPTH_FRAG)),
    shadow: start(SHADOW_VERT, SHADOW_FRAG),
    flatShadow: start(SHADOW_VERT, having('FLAT', SHADOW_FRAG)),
    fill: start(FILL_VERT, FILL_FRAG),
    still: start(FILL_VERT, STILL_FRAG),
  };
}

const openContext = (canvas) => {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, stencil: true, premultipliedAlpha: true });
  return gl && !gl.isContextLost() ? gl : null;
};

// The page has one canvas for all its prints: a second one would cost another set of
// shaders and, on a large screen, some hundred megabytes. `take` moves it to the
// surface that is on the screen, and only that one draws.
let shared = null;
const sharedDesk = () => {
  if (!shared) {
    const canvas = document.createElement('canvas');
    canvas.className = 'table-canvas';
    shared = { canvas, desk: null };
    // Before anyone else hears of it, so that they get a new one when it is back.
    canvas.addEventListener('webglcontextlost', () => { shared.desk = null; });
  }
  return shared;
};
export const sharedCanvas = () => sharedDesk().canvas;

// The driver takes a tenth of a second to build the shaders on a first visit. The
// page goes on meanwhile.
async function readyDesk(canvas) {
  const gl = openContext(canvas);
  if (!gl) return null;
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  const programs = startPrograms(gl);
  while (parallel && !Object.values(programs).every((made) => gl.getProgramParameter(made, parallel.COMPLETION_STATUS_KHR))) {
    await new Promise((resolve) => { setTimeout(resolve, 8); });
    if (gl.isContextLost()) return null;
  }
  return openDesk(canvas, programs);
}

// A renderer for one surface on the shared canvas. `onChange` is called when
// something arrived that the next picture would show.
export async function prepareRenderer(sheets, onChange) {
  const here = sharedDesk();
  here.desk ??= readyDesk(here.canvas);
  const desk = await here.desk;
  return desk && !desk.isLost() ? desk.add(sheets, onChange) : null;
}

// The same at once, on a canvas of its own. The page stops while the shaders are built.
export function createRenderer(canvas, sheets, onChange) {
  const desk = openDesk(canvas);
  const renderer = desk?.add(sheets, onChange) ?? null;
  renderer?.take();
  return renderer && {
    ...renderer,
    dispose() {
      renderer.dispose();
      desk.close();
    },
  };
}

function openDesk(canvas, programs) {
  const gl = openContext(canvas);
  if (!gl) return null;

  const finish = (made) => {
    if (!gl.getProgramParameter(made, gl.LINK_STATUS)) throw new Error('A shader did not build');
    const at = {};
    const count = gl.getProgramParameter(made, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < count; i += 1) {
      const { name } = gl.getActiveUniform(made, i);
      at[name] = gl.getUniformLocation(made, name);
    }
    return { made, at };
  };
  const built = {};
  try {
    for (const [name, made] of Object.entries(programs ?? startPrograms(gl))) built[name] = finish(made);
  } catch {
    return null;
  }

  const buffer = (part, target, data, usage) => {
    const made = gl.createBuffer();
    part.buffers.push(made);
    gl.bindBuffer(target, made);
    gl.bufferData(target, data, usage);
    return made;
  };
  const triangles = ([w, h]) => {
    const list = [];
    for (let j = 0; j < h; j += 1) {
      for (let i = 0; i < w; i += 1) {
        const a = j * (w + 1) + i;
        list.push(a, a + w + 1, a + 1, a + 1, a + w + 1, a + w + 2);
      }
    }
    // The whole sheet as two triangles, for when it is flat.
    const low = h * (w + 1);
    list.push(0, low, w, w, low, low + w);
    return new Uint16Array(list);
  };
  const corners = ([w, h]) => {
    const list = [];
    for (let j = 0; j <= h; j += 1) {
      for (let i = 0; i <= w; i += 1) list.push((i / w) * 2 - 1, (j / h) * 2 - 1);
    }
    return new Float32Array(list);
  };

  const attribute = (index, size, stride, offset) => {
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index, size, gl.FLOAT, false, stride, offset);
  };
  const makePart = (sheet) => {
    const part = { sheet, buffers: [], thumb: null, hand: null, full: null, coming: null, version: 0, looks: -1 };
    part.mesh = gl.createVertexArray();
    gl.bindVertexArray(part.mesh);
    part.meshData = buffer(part, gl.ARRAY_BUFFER, sheet.mesh, gl.DYNAMIC_DRAW);
    attribute(0, 3, 24, 0);
    attribute(1, 3, 24, 12);
    buffer(part, gl.ARRAY_BUFFER, corners(sheet.cells), gl.STATIC_DRAW);
    attribute(2, 2, 8, 0);
    const meshIndex = triangles(sheet.cells);
    buffer(part, gl.ELEMENT_ARRAY_BUFFER, meshIndex, gl.STATIC_DRAW);
    part.meshCount = meshIndex.length - 6;

    part.shadow = gl.createVertexArray();
    gl.bindVertexArray(part.shadow);
    part.shadowData = buffer(part, gl.ARRAY_BUFFER, sheet.shadow, gl.DYNAMIC_DRAW);
    attribute(0, 3, 24, 0);
    attribute(1, 3, 24, 12);
    const shadowIndex = triangles(sheet.shadowCells);
    buffer(part, gl.ELEMENT_ARRAY_BUFFER, shadowIndex, gl.STATIC_DRAW);
    part.shadowCount = shadowIndex.length - 6;
    return part;
  };
  const empty = gl.createVertexArray();
  // Flat paper on a flat table needs only its corners.
  const spread = (count, flat) =>
    gl.drawElements(gl.TRIANGLES, flat ? 6 : count, gl.UNSIGNED_SHORT, flat ? count * 2 : 0);

  const anisotropy = gl.getExtension('EXT_texture_filter_anisotropic');
  const photograph = () => {
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (anisotropy) gl.texParameterf(gl.TEXTURE_2D, anisotropy.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    return texture;
  };
  const upload = (image) => {
    const texture = photograph();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    return texture;
  };
  const drop = (part, kind) => {
    if (part[kind]) gl.deleteTexture(part[kind]);
    part[kind] = null;
  };
  const touch = window.matchMedia('(hover: none) and (pointer: coarse)').matches;
  const blank = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, blank);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array([207, 205, 199]));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);

  let closed = false;
  const listeners = new Set();
  const toothMap = gl.createTexture();
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, toothMap);
  // Smooth paper until the relief arrives; only a print in the hand shows it.
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, 1, 1, 0, gl.RG, gl.UNSIGNED_BYTE, new Uint8Array([128, 128]));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  if (anisotropy) gl.texParameterf(gl.TEXTURE_2D, anisotropy.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  makeTooth(512).then((slopes) => {
    if (closed || gl.isContextLost()) return;
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, toothMap);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, 512, 512, 0, gl.RG, gl.UNSIGNED_BYTE, slopes);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.activeTexture(gl.TEXTURE0);
    for (const tell of listeners) tell();
  });
  gl.activeTexture(gl.TEXTURE0);

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.depthFunc(gl.LEQUAL);
  gl.clearColor(0, 0, 0, 0);

  let owner = null; // the renderer that has the canvas
  const fitted = { w: 0, h: 0 }; // the size it was last given on the page

  // Most of the pile lies still while one print moves. Those from the bottom up
  // that have not changed are kept as one picture of the canvas, and only the
  // rest are drawn again. It is thrown away as soon as anything in it changes.
  const still = { texture: null, target: null, parts: [], key: '' };
  const forget = () => { still.parts = []; };
  const freeStill = () => {
    if (still.texture) gl.deleteTexture(still.texture);
    if (still.target) gl.deleteFramebuffer(still.target);
    still.texture = still.target = null;
    forget();
  };
  const keepStill = () => { // what is on the canvas now
    if (!still.texture) {
      still.texture = gl.createTexture();
      still.target = gl.createFramebuffer();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, still.texture);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, canvas.width, canvas.height);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, still.target);
      gl.framebufferTexture2D(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, still.texture, 0);
    }
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, still.target);
    gl.blitFramebuffer(0, 0, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
  };

  const showStill = () => {
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.useProgram(built.still.made);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, still.texture);
    gl.bindVertexArray(empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND);
  };

  const add = (sheets, onChange) => {
    const parts = sheets.map(makePart);
    let width = 0;
    let height = 0;
    if (onChange) listeners.add(onChange);

    const fit = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 3, Math.sqrt(MAX_PIXELS / (width * height)));
      const pw = Math.round(width * ratio);
      const ph = Math.round(height * ratio);
      if (canvas.width === pw && canvas.height === ph && fitted.w === width && fitted.h === height) return;
      Object.assign(fitted, { w: width, h: height });
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      if (canvas.width === pw && canvas.height === ph) return;
      freeStill();
      canvas.width = pw;
      canvas.height = ph;
    };

    const renderer = {
      // Moves the canvas here. Returns true if it was somewhere else: then it has to be
      // drawn again before anyone sees it.
      take(slot) {
        if (owner === renderer) return false;
        owner = renderer;
        forget();
        if (slot && canvas.parentNode !== slot) slot.append(canvas);
        if (width) fit();
        return true;
      },

      has: () => owner === renderer,

      isFree: () => !owner,

      resize(w, h) {
        width = w;
        height = h;
        if (owner === renderer) fit();
      },

      setThumb(index, image) {
        const part = parts[index];
        if (part.thumb) return;
        part.thumb = upload(image);
        part.version += 1;
        // Fill the picture area the way `object-fit: cover` would.
        const { halfW, halfH } = part.sheet;
        const room = (halfW - 0.027) / (halfH - 0.027);
        const shape = (image.naturalWidth || image.width) / (image.naturalHeight || image.height);
        part.crop = shape > room ? [room / shape, 1] : [1, shape / room];
      },

      // The longest side a full-size copy may have here.
      longest: Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), touch ? FULL_SIDE_TOUCH : FULL_SIDE),

      // The larger copies, `hand` (1800px) and `full`. They come in strips from the
      // top down, and show only once they are complete.
      startCopy(index, kind, [w, h]) {
        const part = parts[index];
        drop(part, 'coming');
        drop(part, kind);
        // Never two full-size photographs at once.
        if (kind === 'full') for (const other of parts) drop(other, 'full');
        part.coming = photograph();
        gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(w, h))) + 1, gl.RGBA8, w, h);
      },

      addStrip(index, { y, w, h, pixels }) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, parts[index].coming);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      },

      finishCopy(index, kind) {
        const part = parts[index];
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, part.coming);
        gl.generateMipmap(gl.TEXTURE_2D);
        part[kind] = part.coming;
        part.coming = null;
      },

      // For a browser that cannot send strips.
      setHand(index, image) {
        drop(parts[index], 'hand');
        parts[index].hand = upload(image);
      },

      dropCopy(index, kind) {
        drop(parts[index], kind);
      },

      // layers: [{ index, shadow, sharp, fine, matte, changed, flat }], bottom first;
      // `sharp` and `fine` bring in the larger copies, `matte` the surface of the paper,
      // and `flat` says that the sheet and its shadow both lie flat. Everything
      // from `dimFrom` on is drawn over a black veil. `cut` is the
      // piece of the sheet to draw: { x, y } points to its raised side, and `from` and
      // `to` are lines across it.
      draw({ origin, eye, layers, dim, dimFrom }) {
        if (owner !== renderer) return;
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.depthMask(true);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
        const slices = layers.length + 1;

        // How many from the bottom up look just as they did in the last frame. Only
        // paper flat on the table counts: it looks the same wherever the eye is.
        const key = `${origin[0]},${origin[1]},${width},${height}`;
        if (still.key !== key) {
          still.key = key;
          forget();
        }
        let calm = 0;
        layers.forEach((layer, n) => {
          const part = parts[layer.index];
          const lies = layer.flat && !layer.cut && !layer.changed && !layer.sharp && !layer.fine && !layer.matte;
          const looks = lies ? part.version : -1;
          if (lies && looks === part.looks && calm === n && n < dimFrom) calm += 1;
          part.looks = looks;
        });
        if (still.parts.length > calm || still.parts.some((index, n) => layers[n].index !== index)) forget();
        const had = still.parts.length;
        // Worth taking again only for a good few more prints than it has.
        const keep = calm - had >= STILL_STEP ? calm : had;

        const frame = ({ made, at }, depth) => {
          gl.useProgram(made);
          gl.uniform2f(at.uCanvas, width, height);
          gl.uniform2f(at.uOrigin, origin[0], origin[1]);
          gl.uniform3f(at.uEye, eye[0], eye[1], eye[2]);
          gl.uniform2f(at.uSlice, depth, 0.98 / slices);
        };

        const veil = () => {
          gl.disable(gl.DEPTH_TEST);
          gl.useProgram(built.fill.made);
          gl.uniform1f(built.fill.at.uAlpha, dim);
          gl.bindVertexArray(empty);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
        };

        const cutTo = ({ at }, cut) => {
          gl.uniform2f(at.uWay, cut?.x ?? 1, cut?.y ?? 0);
          gl.uniform2f(at.uCut, cut?.from ?? -9, cut?.to ?? 9);
        };
        const depthOf = (n) => 1 - ((n + 1) / slices) * 2;

        // Depths first, so that what lies hidden in the pile is not painted for nothing.
        const sink = (from, to) => {
          gl.enable(gl.DEPTH_TEST);
          gl.depthMask(true);
          gl.colorMask(false, false, false, false);
          for (let n = from; n < to; n += 1) {
            const layer = layers[n];
            const part = parts[layer.index];
            const used = layer.cut ? built.cutDepth : built.depth;
            frame(used, depthOf(n));
            if (layer.cut) {
              gl.uniform2f(used.at.uHalf, part.sheet.halfW, part.sheet.halfH);
              cutTo(used, layer.cut);
            }
            gl.bindVertexArray(part.mesh);
            if (layer.changed) {
              gl.bindBuffer(gl.ARRAY_BUFFER, part.meshData);
              gl.bufferSubData(gl.ARRAY_BUFFER, 0, part.sheet.mesh);
            }
            spread(part.meshCount, layer.flat);
          }
          gl.colorMask(true, true, true, true);
          gl.depthMask(false);
        };

        const paintShadow = (layer, part, depth) => {
          const { sheet } = part;
          const used = layer.flat && !layer.cut ? built.flatShadow : built.shadow;
          frame(used, depth);
          const { at } = used;
          gl.uniform2f(at.uHalf, sheet.halfW, sheet.halfH);
          gl.uniform1f(at.uLength, layer.length);
          gl.uniform1f(at.uStrength, layer.shadow);
          gl.uniform2f(at.uTurn, Math.cos(layer.turn), Math.sin(layer.turn));
          gl.bindVertexArray(part.shadow);
          if (layer.changed) {
            gl.bindBuffer(gl.ARRAY_BUFFER, part.shadowData);
            gl.bufferSubData(gl.ARRAY_BUFFER, 0, sheet.shadow);
          }
          if (used === built.shadow) {
            cutTo(used, layer.cut);
            gl.uniform2f(at.uSoft, layer.cut?.reach ?? 9, layer.cut?.soft ?? 1);
          }
          // The upper pieces of a print throw no shadow on the lower ones.
          if (layer.cut) {
            gl.enable(gl.STENCIL_TEST);
            gl.stencilFunc(gl.NOTEQUAL, layer.index + 1, 255);
            gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
          }
          spread(part.shadowCount, layer.flat);
          gl.disable(gl.STENCIL_TEST);
        };

        const paintSheet = (layer, part, depth) => {
          const { sheet } = part;
          const used = layer.cut ? built.cutSheet : built.sheet;
          frame(used, depth);
          if (layer.cut) {
            cutTo(used, layer.cut);
            gl.enable(gl.STENCIL_TEST);
            gl.stencilFunc(gl.ALWAYS, layer.index + 1, 255);
            gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
          }
          const { at } = used;
          gl.uniform2f(at.uHalf, sheet.halfW, sheet.halfH);
          gl.uniform2f(at.uCrop, ...(part.crop ?? [1, 1]));
          gl.uniform1f(at.uLength, layer.length);
          const fine = part.full ? layer.fine : 0;
          const under = fine > 0 && part.hand ? part.hand : part.thumb;
          const over = fine > 0 ? part.full : part.hand;
          gl.uniform1f(at.uSharp, fine || (part.hand ? layer.sharp : 0));
          gl.uniform1i(at.uUnder, 0);
          gl.uniform1i(at.uOver, 1);
          gl.uniform1i(at.uTooth, 2);
          gl.uniform1f(at.uMatte, layer.matte ?? 0);
          const { turn } = sheet;
          gl.uniform3f(at.uRight, turn[0], turn[3], turn[6]);
          gl.uniform3f(at.uDown, turn[1], turn[4], turn[7]);
          gl.activeTexture(gl.TEXTURE1);
          gl.bindTexture(gl.TEXTURE_2D, over ?? blank);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, under ?? blank);
          gl.bindVertexArray(part.mesh);
          spread(part.meshCount, layer.flat);
          gl.disable(gl.STENCIL_TEST);
        };

        const paint = (from, to) => {
          for (let n = from; n < to; n += 1) {
            const layer = layers[n];
            const part = parts[layer.index];
            if (n === dimFrom && dim > 0) veil();
            gl.enable(gl.DEPTH_TEST);
            if (layer.shadow > 0.003) paintShadow(layer, part, depthOf(n));
            paintSheet(layer, part, depthOf(n));
          }
        };

        if (had) showStill();
        if (keep > had) {
          sink(had, keep);
          paint(had, keep);
          keepStill();
          still.parts = layers.slice(0, keep).map((layer) => layer.index);
        }
        sink(keep, layers.length);
        paint(keep, layers.length);
        if (dim > 0 && dimFrom >= layers.length) veil();
      },

      // The table has come to rest: give the memory back.
      rest() {
        if (owner === renderer) freeStill();
      },

      isLost: () => gl.isContextLost(),

      dispose() {
        listeners.delete(onChange);
        if (owner === renderer) owner = null;
        for (const part of parts) {
          for (const kind of ['thumb', 'hand', 'full', 'coming']) drop(part, kind);
          gl.deleteVertexArray(part.mesh);
          gl.deleteVertexArray(part.shadow);
          for (const made of part.buffers) gl.deleteBuffer(made);
        }
      },
    };
    return renderer;
  };

  return {
    add,
    isLost: () => gl.isContextLost(),
    close() {
      closed = true;
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
