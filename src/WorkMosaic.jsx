import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import './work-mosaic.css';

// Prototype: Work as a mosaic of squares. The one under the pointer grows into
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

// Rows of equal squares from the top of the stage, where the open card also
// starts, so a growing card always still covers the pointer.
function squares(count, cols, box, gap, max = Infinity) {
  const rows = Math.ceil(count / cols);
  const side = Math.min(max, (box.w - gap * (cols - 1)) / cols, (box.h - gap * (rows - 1)) / rows);
  const spread = cols > 1 ? (box.w - cols * side) / (cols - 1) : 0;
  const step = Math.min(side + gap, side + spread);
  return Array.from({ length: count }, (_, i) => ({
    x: box.x + (i % cols) * step,
    y: box.y + Math.floor(i / cols) * (side + gap),
    w: side,
    h: side,
  }));
}

const restColumns = (count) => (count <= 5 ? count : Math.ceil(count / 2));

function wideLayout(count, open, side, stage, gap) {
  if (open < 0) return squares(count, restColumns(count), { x: 0, y: 0, ...stage }, gap);
  const openW = stage.w >= 1000 ? Math.min(PIC_W, (stage.w - gap) / 2) : stage.w * 0.56;
  const others = count - 1;
  let boxes;
  let x;
  if (count <= 3) {
    // One row: keep the order and part around the open card.
    const each = Math.min(stage.h, (stage.w - openW - gap * others) / others);
    boxes = Array.from({ length: others }, (_, i) => ({
      x: i * (each + gap) + (i >= open ? openW + gap : 0),
      y: 0,
      w: each,
      h: each,
    }));
    x = open * (each + gap);
  } else {
    // More: the open card takes the half it is in, the rest pack the other half.
    const room = { x: side ? 0 : openW + gap, y: 0, w: stage.w - openW - gap, h: stage.h };
    boxes = squares(others, Math.ceil(Math.sqrt(others)), room, gap);
    x = side ? stage.w - openW : 0;
  }
  boxes.splice(open, 0, { x, y: 0, w: openW, h: stage.h });
  return boxes;
}

// Phones: two columns, with the open card across both.
function narrowLayout(count, open, width, gap, openH) {
  const side = (width - gap) / 2;
  const boxes = [];
  let y = 0;
  let col = 0;
  const later = [];
  for (let i = 0; i < count; i++) {
    if (i === open) {
      if (col === 1 && i + 1 < count) later.push(i + 1);
      if (col === 1 && later.length) {
        boxes[i + 1] = { x: side + gap, y, w: side, h: side };
      }
      if (col === 1) y += side + gap;
      col = 0;
      boxes[i] = { x: 0, y, w: width, h: openH };
      y += openH + gap;
    } else if (!boxes[i]) {
      boxes[i] = { x: col * (side + gap), y, w: side, h: side };
      if (col === 1) y += side + gap;
      col = 1 - col;
    }
  }
  return { boxes, height: y + (col ? side : -gap) };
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

    const settled = () => {
      tiles.forEach((t, i) => t.el.classList.toggle('is-live', i === open));
      // The previews cache their position; a scroll event makes them look again.
      stage.dispatchEvent(new Event('scroll'));
    };

    const tick = (time) => {
      const dt = Math.min(0.034, last ? (time - last) / 1000 : 0.016);
      last = time;
      const decay = Math.exp(-SPEED * dt);
      let moving = false;
      for (const t of tiles) {
        for (const key in t.goal) {
          const gap = t.now[key] - t.goal[key];
          const push = (t.speed[key] + SPEED * gap) * dt;
          t.now[key] = t.goal[key] + (gap + push) * decay;
          t.speed[key] = (t.speed[key] - SPEED * push) * decay;
          const fine = key === 'o' ? 0.002 : 0.2;
          if (Math.abs(t.now[key] - t.goal[key]) > fine) moving = true;
        }
      }
      if (!moving) for (const t of tiles) t.now = { ...t.goal };
      paint();
      if (moving) raf = requestAnimationFrame(tick);
      else {
        raf = last = 0;
        settled();
      }
    };

    const layout = (jump) => {
      width = stage.clientWidth;
      const narrow = width < 700;
      const gap = narrow ? 10 : 16;
      const openW = narrow ? width : width >= 1000 ? Math.min(PIC_W, (width - gap) / 2) : width * 0.56;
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
        settled();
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
    const plan = (i, x, delay) => {
      clearTimeout(timer);
      timer = setTimeout(() => show(i, x), delay);
    };
    const indexOf = (e) => tiles.findIndex((t) => t.el.contains(e.target));
    const middle = (i) => tiles[i].now.x + tiles[i].now.w / 2;

    const onOver = (e) => {
      if (e.pointerType === 'touch') return;
      const i = indexOf(e);
      if (i >= 0) plan(i, e.clientX - stage.getBoundingClientRect().left, OPEN_DELAY);
    };
    const onLeave = (e) => {
      if (e.pointerType !== 'touch') plan(-1, 0, CLOSE_DELAY);
    };
    const onFocus = (e) => {
      const i = indexOf(e);
      if (i >= 0 && e.target.matches(':focus-visible')) show(i, middle(i));
    };
    // Touch has no hover: the first tap opens the card, the next follows it.
    const onClick = (e) => {
      const i = indexOf(e);
      if (i < 0 || (i === open && projects[i].href)) return;
      e.preventDefault();
      show(i === open ? -1 : i, middle(i));
    };

    layout(true);
    const resize = new ResizeObserver(() => {
      if (stage.clientWidth !== width) layout(true);
    });
    resize.observe(stage);
    stage.addEventListener('pointerover', onOver);
    stage.addEventListener('pointerleave', onLeave);
    stage.addEventListener('focusin', onFocus);
    stage.addEventListener('click', onClick);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
      resize.disconnect();
      stage.removeEventListener('pointerover', onOver);
      stage.removeEventListener('pointerleave', onLeave);
      stage.removeEventListener('focusin', onFocus);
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
    <a className="mosaic-tile" href={project.href ?? '#work'}>
      <span className="mosaic-pic">
        <span className="mosaic-art">
          {project.tone ? (
            <span className="mosaic-blank" style={`background:${project.tone}`} />
          ) : (
            <span className={`work-frame work-frame-${project.id}`} ref={frameRef}>
              <Preview id={project.id} />
            </span>
          )}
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
          {project.gap && (
            <span className="work-fact">
              <span className="work-label">{project.gapLabel ?? 'Research Gap:'}</span> {project.gap}
            </span>
          )}
          <span className="work-fact">
            <span className="work-label">Project:</span> {project.project}
          </span>
        </span>
      </span>
    </a>
  );
}
