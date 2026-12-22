import { useEffect, useRef, useState } from 'preact/hooks';
import { Hand, Press, Print } from './PrintParts.jsx';
import { openThumbs } from './photoThumbs.js';
import './photo-table.css';
// Edgar arranges the photographs himself: `npm run arrange` writes this file.
// `prints` runs from the bottom of the pile up, which is also the order they
// fall in; `tallPile` is the same for portrait screens. `wide` and `tall` place
// each print's center on landscape and portrait screens: percent across the
// table, percent down it, and degrees of turn. `size` is how large the prints
// are on each, as a percentage of the largest that suits the screen.
import siteLayout from './photo-layout.json';

// Runs once the section is within `margin` of the screen.
function whenWithin(section, margin, run) {
  if (!('IntersectionObserver' in window)) {
    run();
    return () => {};
  }
  const observer = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    observer.disconnect();
    run();
  }, { rootMargin: `${margin} 0px` });
  observer.observe(section);
  return () => observer.disconnect();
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
  const [heldId, setHeldId] = useState(null);
  const held = prints.find((print) => print.id === heldId);

  // Nothing is fetched at the top of the page. The pictures that fall first come once
  // the visitor has left the hero or reaches for the Photography link; the rest, and
  // the drawing and motion code, within a screen and a half. Without that code the
  // prints still lie on the table as plain pictures.
  useEffect(() => {
    const panel = panelRef.current;
    const thumbs = openThumbs(layout, Array.from(panel.querySelectorAll('.print-photo img')));
    const unmounted = new AbortController();
    const start = () => thumbs.start();
    const link = document.querySelector('nav a[href="#photography"]');
    for (const type of ['pointerenter', 'touchstart', 'focus']) {
      link?.addEventListener(type, start, { passive: true, once: true, signal: unmounted.signal });
    }
    let gone = false;
    const table = () => {
      import('./photoTableMotion.js').then(
        ({ createPhotoTable }) => {
          if (gone) return;
          panel.classList.remove('is-plain');
          motionRef.current = createPhotoTable(panel, layout, setHeldId, thumbs);
        },
        () => {
          if (gone) return;
          panel.classList.add('is-plain');
          // Probably no connection: another round when it is back.
          window.addEventListener('online', () => {
            thumbs.retry();
            table();
          }, { once: true, signal: unmounted.signal });
        },
      );
    };
    const watches = [
      whenWithin(panel, '225%', start),
      whenWithin(panel, '150%', () => {
        table(); // first in the line: nothing falls without it
        thumbs.all();
      }),
    ];
    return () => {
      gone = true;
      unmounted.abort();
      for (const unwatch of watches) unwatch();
      thumbs.dispose();
      motionRef.current?.dispose();
    };
  }, []);

  return (
    <section
      className="photography-panel print-surface"
      id="photography"
      aria-labelledby="photography-heading"
      ref={panelRef}
    >
      <TableIntro inert={Boolean(held)} />

      <div className="table-canvas-slot" aria-hidden="true" />
      <ul className="photo-table" aria-label="Photographs on a table" style={sizeStyle(layout)}>
        {prints.map((print) => (
          <Print
            print={print}
            key={print.id}
            inert={Boolean(held) && held !== print}
            keys="photo-table-keys"
            pixels={print.portrait ? [862, 1300] : [1100, 730]}
            style={{
              '--wide-x': print.wide[0],
              '--wide-y': print.wide[1],
              '--wide-r': `${print.wide[2]}deg`,
              '--tall-x': print.tall[0],
              '--tall-y': print.tall[1],
              '--tall-r': `${print.tall[2]}deg`,
            }}
          />
        ))}
      </ul>

      <Hand held={held} onPutBack={() => motionRef.current?.putBack()}>
        Drag to turn it. <Press capital /> the table to put it down there.
      </Hand>

      <p className="visually-hidden" id="photo-table-keys">
        Enter picks the print up. Arrow keys move it.
      </p>
    </section>
  );
}
