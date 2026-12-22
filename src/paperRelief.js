// The relief of the matte paper, for photoTableGL.js.
//
// Slopes of a paper surface that repeats without a seam: noise with only a narrow
// range of sizes left in it, so it is even all over and has no pattern. It takes about
// 15 ms in all and stops between its steps, so that the page can go on if it must be
// made there.
export function* paperRelief(n) { // n is a power of two
  const wrap = n - 1;
  let state = 7;
  let rough = new Float32Array(n * n);
  for (let i = 0; i < rough.length; i += 1) {
    state = (state * 16807) % 2147483647;
    rough[i] = state / 2147483647 - 0.5;
  }
  // One pass of a running mean along the rows, turned on its side.
  const smear = (from, reach) => {
    const to = new Float32Array(n * n);
    for (let y = 0; y < n; y += 1) {
      let sum = 0;
      for (let x = -reach; x <= reach; x += 1) sum += from[y * n + (x & wrap)];
      for (let x = 0; x < n; x += 1) {
        to[x * n + y] = sum / (2 * reach + 1);
        sum += from[y * n + ((x + reach + 1) & wrap)] - from[y * n + ((x - reach) & wrap)];
      }
    }
    return to;
  };
  function* blur(from, reach) {
    let to = from;
    for (let i = 0; i < 4; i += 1) {
      yield;
      to = smear(to, reach);
    }
    return to;
  }
  rough = yield* blur(rough, 1);
  const broad = yield* blur(rough, 3);
  yield;
  const height = rough.map((value, i) => value - broad[i]);
  const slopes = new Float32Array(n * n * 2);
  let power = 0;
  for (let y = 0; y < n; y += 1) {
    for (let x = 0; x < n; x += 1) {
      const i = y * n + x;
      slopes[i * 2] = height[y * n + ((x - 1) & wrap)] - height[y * n + ((x + 1) & wrap)];
      slopes[i * 2 + 1] = height[((y - 1) & wrap) * n + x] - height[((y + 1) & wrap) * n + x];
      power += slopes[i * 2] ** 2 + slopes[i * 2 + 1] ** 2;
    }
  }
  yield;
  const scale = (0.13 * 255) / Math.sqrt(power / (n * n * 2));
  // Clamped and rounded as it is stored.
  return new Uint8Array(new Uint8ClampedArray(slopes.map((slope) => 127.5 + slope * scale)).buffer);
}
