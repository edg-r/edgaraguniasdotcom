import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import './work-mosaic.css';

// Work as a mosaic of tiles. The one under the pointer grows into
// the full card and the rest shrink and slide out of its way.
//
// Every tile holds its card at full size. A tile's box clips it, so growing is
// a matter of moving four numbers per tile. One critically damped spring drives
// them all, which lets the pointer change its mind halfway without a jolt.

const PIC_W = 600;
const PIC_H = 375;
const SPEED = 9.5;
const OPEN_DELAY = 90;
const CLOSE_DELAY = 220;

// Fill a box completely with rows of tiles, as close to square as they can be.
function pack(count, box, gap) {
  let best;
  for (let rows = 1; rows <= count; rows += 1) {
    const h = (box.h - gap * (rows - 1)) / rows;
    const w = (box.w * rows) / count;
    const miss = Math.abs(Math.log(w / h));
    if (!best || miss < best.miss) best = { rows, h, miss };
  }
  const boxes = [];
  for (let row = 0; row < best.rows; row += 1) {
    const inRow = Math.floor((count + row) / best.rows);
    const w = (box.w - gap * (inRow - 1)) / inRow;
    for (let i = 0; i < inRow; i += 1) {
      boxes.push({ x: box.x + i * (w + gap), y: box.y + row * (best.h + gap), w, h: best.h });
    }
  }
  return boxes;
}

// The tiles always fill the whole stage. The open card takes the half the
// pointer is in, full height and a little over half the width, so it always
// covers the pointer that opened it. The rest fill the other side.
const cardWidth = (width) => width * (width >= 1000 ? 0.515 : 0.56);

function wideLayout(count, open, side, stage, gap) {
  if (open < 0) {
    if (count !== 3) return pack(count, { x: 0, y: 0, ...stage }, gap);
    const lead = stage.w * 0.58;
    return [
      { x: 0, y: 0, w: lead, h: stage.h },
      ...pack(2, { x: lead + gap, y: 0, w: stage.w - lead - gap, h: stage.h }, gap),
    ];
  }
  const w = cardWidth(stage.w);
  const boxes = pack(count - 1, { x: side ? 0 : w + gap, y: 0, w: stage.w - w - gap, h: stage.h }, gap);
  boxes.splice(open, 0, { x: side ? stage.w - w : 0, y: 0, w, h: stage.h });
  return boxes;
}

// Phones: two columns, with the open card across both. When an odd number of
// squares would leave a hole, the first of them spans the row instead.
function narrowLayout(count, open, width, gap, openH) {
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

export function WorkMosaic({ projects, Preview, usePointer, onIntent }) {
  const stageRef = useRef(null);

  useLayoutEffect(() => {
    const stage = stageRef.current;
    const tiles = Array.from(stage.children, (el, i) => ({
      el,
      pic: el.querySelector('.mosaic-pic'),
      art: el.querySelector('.mosaic-art'),
      body: el.querySelector('.work-body'),
      name: el.querySelector('.mosaic-name'),
      focus: projects[i].focus ?? 0.5,
      now: null,
      speed: { x: 0, y: 0, w: 0, h: 0, o: 0 },
      goal: null,
    }));
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    let open = -1;
    let side = 0;
    let raf = 0;
    let last = 0;
    let timer = 0;
    let width = 0;

    const paint = () => {
      for (const t of tiles) {
        const { x, y, w, h, o } = t.now;
        const picH = h + (t.picH - h) * o;
        // The picture always covers its box, cropped around the project's focus.
        const scale = Math.max(w / PIC_W, picH / PIC_H);
        const dx = (w - PIC_W * scale) * t.focus;
        t.el.style.width = `${w}px`;
        t.el.style.height = `${h}px`;
        t.el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        t.pic.style.height = `${picH}px`;
        t.art.style.transform = `translate3d(${dx}px, ${(picH - PIC_H * scale) / 2}px, 0) scale(${scale})`;
        t.body.style.transform = `translate3d(0, ${picH + (1 - o) * 24}px, 0)`;
        t.body.style.opacity = Math.max(0, o * 2 - 1);
        t.name.style.opacity = Math.max(0, 1 - o * 2.4);
      }
    };

    // Let the pointer reach the open card's picture.
    const wake = () => {
      tiles.forEach((t, i) => t.el.classList.toggle('is-live', i === open));
      // The previews cache their position; a scroll event makes them look again.
      stage.dispatchEvent(new Event('scroll'));
    };

    const tick = (time) => {
      const dt = Math.min(0.034, last ? (time - last) / 1000 : 0.016);
      last = time;
      const decay = Math.exp(-SPEED * dt);
      let busy = false;
      for (const t of tiles) {
        for (const key in t.goal) {
          const gap = t.now[key] - t.goal[key];
          const push = (t.speed[key] + SPEED * gap) * dt;
          t.now[key] = t.goal[key] + (gap + push) * decay;
          t.speed[key] = (t.speed[key] - SPEED * push) * decay;
          const fine = key === 'o' ? 0.002 : 0.2;
          if (Math.abs(t.now[key] - t.goal[key]) > fine) busy = true;
        }
      }
      if (!busy) for (const t of tiles) t.now = { ...t.goal };
      paint();
      // The last few pixels take a while, so wake the card before it lands.
      if (open >= 0 && tiles[open].now.o > 0.95 && !tiles[open].el.classList.contains('is-live')) wake();
      if (busy) raf = requestAnimationFrame(tick);
      else {
        raf = last = 0;
        wake();
      }
    };

    const layout = (jump) => {
      width = stage.clientWidth;
      const narrow = width < 700;
      const gap = narrow ? 10 : 16;
      const openW = narrow ? width : cardWidth(width);
      let tallest = 0;
      for (const t of tiles) {
        t.body.style.width = `${openW}px`;
        t.picH = (openW * PIC_H) / PIC_W;
        t.full = t.picH + t.body.offsetHeight;
        tallest = Math.max(tallest, t.full);
      }
      let boxes;
      let height = tallest;
      if (narrow) ({ boxes, height } = narrowLayout(tiles.length, open, width, gap, open < 0 ? 0 : tiles[open].full));
      else boxes = wideLayout(tiles.length, open, side, { w: width, h: height }, gap);
      stage.style.height = `${height}px`;
      tiles.forEach((t, i) => {
        t.goal = { ...boxes[i], o: i === open ? 1 : 0 };
        t.el.classList.toggle('is-open', i === open);
        if (i !== open) t.el.classList.remove('is-live');
      });
      if (jump || reduce.matches || !tiles[0].now) {
        cancelAnimationFrame(raf);
        raf = last = 0;
        for (const t of tiles) {
          t.now = { ...t.goal };
          for (const key in t.speed) t.speed[key] = 0;
        }
        paint();
        wake();
      } else if (!raf) raf = requestAnimationFrame(tick);
    };

    const show = (i, x) => {
      if (i === open) return;
      if (i >= 0) {
        side = x > width / 2 ? 1 : 0;
        onIntent?.(projects[i]);
      }
      open = i;
      layout(false);
    };
    // Where the pointer is when the card opens decides its side, so keep track.
    let pointerX = 0;
    const onMove = (e) => {
      pointerX = e.clientX;
    };
    const plan = (i, delay) => {
      clearTimeout(timer);
      timer = setTimeout(() => show(i, pointerX - stage.getBoundingClientRect().left), delay);
    };
    const indexOf = (e) => tiles.findIndex((t) => t.el.contains(e.target));
    const middle = (i) => tiles[i].now.x + tiles[i].now.w / 2;

    const onOver = (e) => {
      if (e.pointerType === 'touch') return;
      onMove(e);
      const i = indexOf(e);
      if (i >= 0) plan(i, OPEN_DELAY);
    };
    const onLeave = (e) => {
      if (e.pointerType !== 'touch') plan(-1, CLOSE_DELAY);
    };
    const onFocus = (e) => {
      const i = indexOf(e);
      if (i >= 0 && e.target.matches(':focus-visible')) show(i, middle(i));
    };
    const onBlur = (e) => {
      if (!stage.contains(e.relatedTarget) && !stage.matches(':hover')) plan(-1, CLOSE_DELAY);
    };
    // Touch has no hover: the first tap opens the card, the next follows it.
    const onClick = (e) => {
      const i = indexOf(e);
      if (i < 0 || i === open) return;
      e.preventDefault();
      show(i, middle(i));
    };

    layout(true);
    const resize = new ResizeObserver(() => {
      if (stage.clientWidth !== width) layout(true);
    });
    resize.observe(stage);
    stage.addEventListener('pointerover', onOver);
    stage.addEventListener('pointermove', onMove, { passive: true });
    stage.addEventListener('pointerleave', onLeave);
    stage.addEventListener('focusin', onFocus);
    stage.addEventListener('focusout', onBlur);
    stage.addEventListener('click', onClick);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
      resize.disconnect();
      stage.removeEventListener('pointerover', onOver);
      stage.removeEventListener('pointermove', onMove);
      stage.removeEventListener('pointerleave', onLeave);
      stage.removeEventListener('focusin', onFocus);
      stage.removeEventListener('focusout', onBlur);
      stage.removeEventListener('click', onClick);
    };
  }, [projects]);

  return (
    <>
      <div className="work-head">
        <h2 id="work-heading">Work</h2>
      </div>
      <div className="mosaic" ref={stageRef}>
        {projects.map((project) => (
          <Tile key={project.id} project={project} Preview={Preview} usePointer={usePointer} />
        ))}
      </div>
    </>
  );
}

function Tile({ project, Preview, usePointer }) {
  const frameRef = useRef(null);
  usePointer(frameRef, project.id);
  return (
    <a className="mosaic-tile" href={project.href}>
      <span className="mosaic-pic">
        <span className="mosaic-art">
          <span className={`work-frame work-frame-${project.id}`} ref={frameRef}>
            <Preview id={project.id} />
          </span>
        </span>
      </span>
      <span className="mosaic-name" aria-hidden="true">
        <span>{project.short}</span>
      </span>
      <span className="work-body">
        <span className="work-meta">
          <span className="work-kind">{project.kind}</span>
          <time className="work-published">{project.published}</time>
        </span>
        <span className="work-title">{project.title}</span>
        <span className="work-facts">
          <span className="work-fact">
            <span className="work-label">{project.gapLabel ?? 'Research Gap:'}</span> {project.gap}
          </span>
          <span className="work-fact">
            <span className="work-label">Project:</span> {project.project}
          </span>
        </span>
      </span>
    </a>
  );
}
