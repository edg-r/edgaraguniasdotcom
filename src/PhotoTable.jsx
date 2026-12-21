import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import './photo-table.css';
// Edgar arranges the photographs himself: `npm run arrange` writes this file.
// `prints` runs from the bottom of the pile up, which is also the order they
// fall in; `tallPile` is the same for portrait screens. `wide` and `tall` place
// each print's center on landscape and portrait screens: percent across the
// table, percent down it, and degrees of turn. `size` is how large the prints
// are on each, as a percentage of the largest that suits the screen.
import siteLayout from './photo-layout.json';

// The files wait until the table is within a screen and a half, which keeps
// them out of the first page load but ready before the prints drop.
function useNear(ref) {
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (!('IntersectionObserver' in window)) {
      setNear(true);
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        setNear(true);
        observer.disconnect();
      },
      { rootMargin: '150% 0px' },
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return near;
}

// The bottom of the pile falls first, so on a slow connection its pictures come
// first. Portrait screens have their own pile.
const FIRST = 12;
const fallsFirst = ({ prints, tallPile }) => {
  const tall = tallPile && window.matchMedia('(max-aspect-ratio: 1/1)').matches;
  return new Set((tall ? tallPile : prints.map((print) => print.id)).slice(0, FIRST));
};

// "Click" for a mouse, "tap" for a finger, without knowing which at build time.
function Press({ capital }) {
  return (
    <>
      <span className="for-mouse">{capital ? 'Click' : 'click'}</span>
      <span className="for-touch">{capital ? 'Tap' : 'tap'}</span>
    </>
  );
}

const sizeStyle = ({ size }) => size && { '--wide-size': size.wide / 100, '--tall-size': size.tall / 100 };

export function TableIntro({ inert }) {
  return (
    <div className="photography-intro" inert={inert}>
      <div className="photography-title">
        <h2 id="photography-heading">Photography</h2>
        <p className="photography-hint">
          Drag them around, or <Press /> one to pick it up.
        </p>
      </div>
      <a
        className="pill-link"
        href="https://www.instagram.com/edgaragunias/"
        target="_blank"
        rel="noreferrer"
        aria-label="Open @edgaragunias on Instagram"
      >
        @edgaragunias ↗
      </a>
    </div>
  );
}

// The motion code owns the classes on the section itself, so its className stays
// fixed here and a render cannot wipe them.
export function PhotoTable({ layout = siteLayout }) {
  const { prints } = layout;
  const panelRef = useRef(null);
  const motionRef = useRef(null);
  const near = useNear(panelRef);
  const first = useMemo(() => near && fallsFirst(layout), [near, layout]);
  const [heldId, setHeldId] = useState(null);
  const held = prints.find((print) => print.id === heldId);

  // The drawing and motion code arrives with the thumbnails. Without it the
  // prints still lie on the table as plain pictures.
  useEffect(() => {
    if (!near) return undefined;
    let gone = false;
    import('./photoTableMotion.js').then(
      ({ createPhotoTable }) => {
        if (gone) return;
        motionRef.current = createPhotoTable(panelRef.current, layout, setHeldId);
      },
      () => panelRef.current?.classList.add('is-plain'),
    );
    return () => {
      gone = true;
      motionRef.current?.dispose();
    };
  }, [near]);

  return (
    <section
      className="photography-panel"
      id="photography"
      aria-labelledby="photography-heading"
      ref={panelRef}
    >
      <TableIntro inert={Boolean(held)} />

      <canvas className="table-canvas" aria-hidden="true" />
      <ul className="photo-table" aria-label="Photographs on a table" style={sizeStyle(layout)}>
        {prints.map((print) => (
          <li
            className={`print${print.portrait ? ' is-portrait' : ''}`}
            key={print.id}
            inert={Boolean(held) && held !== print}
            style={{
              '--wide-x': print.wide[0],
              '--wide-y': print.wide[1],
              '--wide-r': `${print.wide[2]}deg`,
              '--tall-x': print.tall[0],
              '--tall-y': print.tall[1],
              '--tall-r': `${print.tall[2]}deg`,
            }}
          >
            <span className="print-shadow is-contact" />
            <span className="print-shadow is-lifted" />
            <button
              className="print-card"
              type="button"
              aria-label={print.alt}
              aria-describedby="photo-table-keys"
            >
              <span className="print-photo">
                <img
                  fetchPriority={first ? (first.has(print.id) ? 'high' : 'low') : undefined}
                  src={near ? `/images/gallery/${print.id}-thumb.webp` : undefined}
                  alt=""
                  width={print.portrait ? 862 : 1100}
                  height={print.portrait ? 1300 : 730}
                  draggable={false}
                  decoding="async"
                />
                <span className="print-full" />
                <span className="print-sheen" />
              </span>
            </button>
          </li>
        ))}
      </ul>

      <div className="table-dim" aria-hidden="true" />
      <div className="table-hand" inert={!held}>
        <button
          className="pill-link table-put-back"
          type="button"
          onClick={() => motionRef.current?.putBack()}
        >
          Put back
        </button>
        <p className="table-hand-hint" aria-hidden="true">
          Drag to turn it. <Press capital /> the table to put it down there.
        </p>
      </div>

      <p className="visually-hidden" id="photo-table-keys">
        Enter picks the print up. Arrow keys move it.
      </p>
      <p className="visually-hidden" role="status">
        {held ? 'Picked up. Arrow keys turn the print. Escape puts it back.' : ''}
      </p>
    </section>
  );
}
