// The sizes of the Work mosaic. scripts/boot.js needs them too: it gives the mosaic its
// height before the page is first laid out, so that the page does not grow when the
// application starts, which would lose the visitor's place in it.

export const PIC_W = 600;
export const PIC_H = 375;

export const cardWidth = (width) => width * (width >= 1000 ? 0.515 : 0.56);

// Phones: two columns, with the open card across both. When an odd number of
// squares would leave a hole, the first of them spans the row instead.
export function narrowLayout(count, open, width, gap, openH) {
  const side = (width - gap) / 2;
  const boxes = [];
  let y = 0;
  const run = (from, to) => {
    let i = from;
    if ((to - from) % 2) {
      boxes[i++] = { x: 0, y, w: width, h: width * 0.8 };
      y += width * 0.8 + gap;
    }
    for (; i < to; i += 2) {
      boxes[i] = { x: 0, y, w: side, h: side };
      boxes[i + 1] = { x: side + gap, y, w: side, h: side };
      y += side + gap;
    }
  };
  if (open < 0) run(0, count);
  else {
    run(0, open);
    boxes[open] = { x: 0, y, w: width, h: openH };
    y += openH + gap;
    run(open + 1, count);
  }
  return { boxes, height: y - gap };
}

// Gives every card its full width and measures it. `fulls` are the heights of the open cards.
export function measureCards(stage) {
  const width = stage.clientWidth;
  const narrow = width < 700;
  const openW = narrow ? width : cardWidth(width);
  const picH = (openW * PIC_H) / PIC_W;
  const bodies = Array.from(stage.children, (tile) => tile.querySelector('.work-body'));
  for (const body of bodies) body.style.width = `${openW}px`;
  const fulls = bodies.map((body) => picH + body.offsetHeight);
  return { width, narrow, gap: narrow ? 10 : 16, picH, fulls };
}

// The height of the mosaic while no card is open.
export function closedHeight(stage) {
  const { width, narrow, gap, fulls } = measureCards(stage);
  return narrow ? narrowLayout(fulls.length, -1, width, gap, 0).height : Math.max(...fulls);
}
