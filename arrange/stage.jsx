// The table itself, inside a frame the size of a visitor's screen, so the
// site's own styles measure it as they would for a visitor. For a preview it
// runs the real section; for arranging it draws the same paper, at rest.
import { render } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { TableIntro, PhotoTable } from '../src/PhotoTable.jsx';
import { buildMesh, buildShadow, CARD_RATIO, createSheet, shapeSheet } from '../src/photoPaper.js';
import { createRenderer } from '../src/photoTableGL.js';
import '../src/styles.css';
import './stage.css';
import { pileIn, placeAt, screenSize, spot } from './layout.js';

const desk = window.parent.arrangeDesk; // what the page around this frame offers
const pictures = new Map(); // thumbnails already loaded, by address
const flat = { p: 0, l: 0, rx: 0, ry: 0 };

const thumb = (id, revs) => `/images/gallery/${id}-thumb.webp${revs[id] ? `?v=${revs[id]}` : ''}`;

function draw(renderer, canvas, set, spots, pile, size) {
  const draws = pile.map((id) => {
    const index = set.findIndex((item) => item.id === id);
    const { sheet } = set[index];
    const at = spots.get(id);
    shapeSheet(sheet, { ...flat, r: at.r });
    buildMesh(sheet, at.x, at.y, size.print, 0);
    buildShadow(sheet, at.x, at.y, size.print, 0, null);
    return { index, length: size.print, turn: (at.r * Math.PI) / 180, shadow: 1, sharp: 0, changed: true };
  });
  renderer.draw({
    origin: [0, size.head],
    eye: [size.w / 2, size.h / 2, Math.max(size.w, size.h, 900) * 1.15],
    layers: draws,
    dim: 0,
    dimFrom: draws.length,
  });
}

function Table({ doc, view, selected, guide, zoom, revs }) {
  const size = screenSize(view, doc.size[view]);
  const pile = pileIn(doc, view);
  const spots = new Map(doc.prints.map((print) => [print.id, spot(print, view, size)]));
  const holder = useRef(null);
  const paper = useRef(null);
  const gesture = useRef(null);
  const [, setLoaded] = useState(0);
  const [plain, setPlain] = useState(false);

  // Drawn again from scratch only when the photos themselves change.
  const key = doc.prints.map((print) => `${print.id}${print.portrait ? 'p' : ''}${revs[print.id] ?? ''}`).sort().join(' ');
  const set = useMemo(
    () => doc.prints.map((print) => ({ id: print.id, src: thumb(print.id, revs), sheet: createSheet(print.portrait) })),
    [key],
  );
  useLayoutEffect(() => {
    const canvas = document.createElement('canvas');
    canvas.className = 'table-canvas';
    holder.current.replaceChildren(canvas);
    let renderer = null;
    try {
      renderer = createRenderer(canvas, set.map((item) => item.sheet));
    } catch { /* plain prints will do */ }
    renderer?.resize(size.w, size.h + size.head);
    paper.current = renderer && { renderer, canvas, given: new Set() };
    setPlain(!renderer);
    const lost = () => {
      paper.current = null;
      setPlain(true);
    };
    canvas.addEventListener('webglcontextlost', lost);
    for (const { src } of set) {
      if (pictures.has(src)) continue;
      const image = new Image();
      pictures.set(src, image);
      image.onload = () => setLoaded((count) => count + 1);
      image.onerror = () => pictures.delete(src);
      image.src = src;
    }
    return () => {
      canvas.removeEventListener('webglcontextlost', lost);
      renderer?.dispose();
    };
  }, [set]);
  useLayoutEffect(() => {
    if (!paper.current) return;
    const { renderer, canvas, given } = paper.current;
    set.forEach(({ src }, index) => {
      const image = pictures.get(src);
      if (given.has(index) || !image?.complete || !image.naturalWidth) return;
      renderer.setThumb(index, image);
      given.add(index);
    });
    draw(renderer, canvas, set, spots, pile, size);
  });

  const point = (event) => ({ x: event.clientX, y: event.clientY - size.head });

  const take = (event, print) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    desk.select(print.id);
    const from = point(event);
    const at = spots.get(print.id);
    gesture.current = { kind: 'move', print, dx: at.x - from.x, dy: at.y - from.y, from, started: false };
  };
  const takeTurn = (event, print) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    const { x, y } = point(event);
    const at = spots.get(print.id);
    gesture.current = { kind: 'turn', print, at, start: Math.atan2(y - at.y, x - at.x), started: false };
  };
  const move = (event) => {
    const held = gesture.current;
    if (!held) return;
    const { x, y } = point(event);
    // A click with a slightly shaky hand is not a move.
    if (!held.started && held.kind === 'move' && Math.hypot(x - held.from.x, y - held.from.y) * zoom < 3) return;
    if (!held.started) desk.begin();
    held.started = true;
    const { print } = held;
    if (held.kind === 'move') {
      desk.place(print.id, placeAt(print, view, x + held.dx, y + held.dy, print[view][2], size));
    } else {
      const swing = ((Math.atan2(y - held.at.y, x - held.at.x) - held.start) * 180) / Math.PI;
      const turn = ((swing + 540) % 360) - 180;
      const r = Math.round(Math.min(14, Math.max(-14, print[view][2] + turn)) * 2) / 2 + 0;
      desk.place(print.id, [print[view][0], print[view][1], r]);
    }
  };
  const drop = () => {
    if (gesture.current?.started) desk.end();
    gesture.current = null;
  };

  const chosen = doc.prints.find((print) => print.id === selected);
  const box = (print) => (print.portrait
    ? { w: size.print * CARD_RATIO, h: size.print }
    : { w: size.print, h: size.print * CARD_RATIO });
  const lay = (print) => {
    const at = spots.get(print.id);
    const { w, h } = box(print);
    return `translate3d(${at.x - w / 2}px, ${at.y - h / 2}px, 0) rotate(${at.r}deg)`;
  };

  return (
    <section
      className={`photography-panel is-ready is-arranging${plain ? '' : ' is-gl'}`}
      style={{ '--zoom': zoom }}
      onPointerDown={(event) => { if (!event.target.closest('.print-card, .mark')) desk.select(null); }}
      onPointerMove={move}
      onPointerUp={drop}
      onPointerCancel={drop}
    >
      <TableIntro inert />
      <div ref={holder} />
      <ul className="photo-table" aria-label="Photographs on the table" style={{ '--print': `${size.print}px` }}>
        {doc.prints.map((print) => (
          <li className={`print${print.portrait ? ' is-portrait' : ''}`} key={print.id} style={{ zIndex: pile.indexOf(print.id) + 2 }}>
            <span className="print-shadow is-contact" style={{ transform: lay(print) }} />
            <button
              className="print-card"
              type="button"
              data-id={print.id}
              aria-label={print.alt || 'New photo'}
              aria-pressed={print.id === selected}
              style={{ transform: lay(print) }}
              onPointerDown={(event) => take(event, print)}
              onFocus={() => desk.select(print.id)}
            >
              <span className="print-photo"><img src={thumb(print.id, revs)} alt="" draggable={false} /></span>
            </button>
          </li>
        ))}
      </ul>
      <div className="marks" style={{ top: `${size.head}px` }}>
        {guide && <span className="guide" />}
        {chosen && (
          <span className="mark" style={{ width: `${box(chosen).w}px`, height: `${box(chosen).h}px`, transform: lay(chosen) }}>
            <span className="mark-turn" title="Drag to turn" onPointerDown={(event) => takeTurn(event, chosen)} />
          </span>
        )}
      </div>
    </section>
  );
}

function Stage() {
  const [shown, setShown] = useState(null);
  useEffect(() => {
    desk.attach({ show: setShown });
    const onKey = (event) => desk.key(event);
    const point = (event) => ({ x: event.clientX, y: event.clientY - screenSize(desk.view()).head });
    const over = (event) => {
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
    };
    const drop = (event) => {
      event.preventDefault();
      desk.drop(event.dataTransfer, point(event));
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('dragover', over);
    window.addEventListener('drop', drop);
  }, []);
  return shown && <Table {...shown} />;
}

const layout = desk?.previewing();
if (desk) render(layout ? <PhotoTable layout={layout} /> : <Stage />, document.getElementById('stage'));
