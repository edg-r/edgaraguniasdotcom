// The sizes of the Work rows. scripts/boot.js needs them too: it puts the rows in place
// before the page is first laid out, so that the page does not grow when the application
// starts, which would lose the visitor's place in it.

// Measures every row and gives the list room for its longest project, so choosing one
// never changes the height of the page. `height(o)` is a row's height, from shut (0) to open (1).
export function measureRows(list) {
  const rows = Array.from(list.children, (el) => {
    const full = el.offsetHeight;
    const more = el.querySelector('.work-more').offsetHeight;
    const [title, text] = ['.work-title', '.work-text'].map((name) => {
      const part = el.querySelector(name);
      return part.offsetTop + part.offsetHeight;
    });
    // Beside each other or one above the other, the lower of the two ends the row.
    const end = (o) => Math.max(title, text - more * (1 - o));
    return { height: (o) => full - end(1) + end(o) };
  });
  const one = rows.slice(0, rows.length / 2); // each row is in the list twice
  const height = one.reduce((sum, r) => sum + r.height(0), 0) + Math.max(...one.map((r) => r.height(1) - r.height(0)));
  list.parentElement.style.setProperty('--reel-height', `${height}px`);
  return rows;
}

// Shows row `k` at the top, or partly past it, and the rest below it. `k` counts up for
// ever; `last` is the last row to show, and `open` says how far open each row is.
export function placeRows(list, rows, k, last, open) {
  const count = rows.length;
  const first = Math.floor(k + 1e-6);
  const shown = new Set();
  let y = 0;
  for (let i = first; i <= last; i += 1) {
    const n = i % count;
    const { style } = list.children[n];
    const o = open(n);
    const h = rows[n].height(o);
    if (i === first) y = -(k - first) * h;
    shown.add(n);
    style.transform = `translate3d(0, ${y}px, 0)`;
    // A row covers what the one above it has not opened yet.
    style.zIndex = i - first + 1;
    list.children[n].querySelector('.work-more').style.clipPath =
      o > 0.999 ? 'none' : `inset(-4px -4px ${(1 - o) * 100}% -4px)`;
    y += h;
  }
  for (let n = 0; n < count; n += 1) list.children[n].style.visibility = shown.has(n) ? '' : 'hidden';
}

export function restRows(list) {
  placeRows(list, measureRows(list), 0, list.children.length / 2 - 1, (n) => (n === 0 ? 1 : 0));
}
