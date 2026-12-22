import { useEffect, useRef, useState } from 'preact/hooks';
import { Hand, Press, Print } from './PrintParts.jsx';
import { openThumbs } from './photoThumbs.js';

// From the bottom of the pile up. `paper` is width and height as shares of the long side
// of the landscape print, border and all, so that neither photograph is cropped.
const layout = {
  prints: [
    {
      id: 'about-father-and-children',
      portrait: true,
      paper: [0.8276, 1.2345],
      turn: 5,
      pixels: [671, 1024],
      alt: 'A father with two children at an outdoor gathering',
      location: '2004 Sicily, Italy - Naval Air Station Sigonella',
      description: 'Pictured my father and my little brother Stefano',
    },
    {
      id: 'about-family',
      paper: [1, 0.8118],
      turn: -6,
      pixels: [1800, 1442],
      alt: '2002 class photo at the Bolling Air Force Base Child Development Center',
      location: '2002 Bolling Airforce Base, DC',
      description: 'When my dad was still active duty and my mother was attending Georgetown.',
    },
  ],
};

// Fetched only for a print in the hand, where a larger file than the one on show exists.
const files = {
  'about-family': { full: '/images/about-family-full.webp', pixels: [3626, 2905] },
};

const STILL = 150; // ms without a scroll before the drawing code may start

// The prints lie on the graduation photograph, which is always one screen down the page:
// the push from the hero is only the scroll. So this layer stays in one place there, and
// they leave and come back with the photograph. `started` is the first sign that the
// visitor is heading this way; `lockup` returns the left end of the settled heading.
export function AboutPrints({ started, lockup, onHeld }) {
  const panelRef = useRef(null);
  const motionRef = useRef(null);
  const [heldId, setHeldId] = useState(null);
  const held = layout.prints.find((print) => print.id === heldId);

  useEffect(() => {
    if (!started) return undefined;
    const panel = panelRef.current;
    const thumbs = openThumbs(layout, Array.from(panel.querySelectorAll('.print-photo img')), (id) => `/images/${id}.webp`);
    const done = new AbortController();
    const { signal } = done;
    const load = () => import('./aboutSurface.js');
    let asked = false;
    const begin = () => {
      if (asked) return;
      asked = true;
      load().then(
        ({ createAboutPrints }) => {
          if (signal.aborted) return;
          panel.classList.remove('is-plain');
          motionRef.current = createAboutPrints(panel, layout, (id) => {
            setHeldId(id);
            onHeld(Boolean(id));
          }, thumbs, { files, lockup });
        },
        () => {
          if (signal.aborted) return;
          panel.classList.add('is-plain'); // they still lie there, as plain pictures
          window.addEventListener('online', () => {
            asked = false;
            thumbs.retry();
            begin();
          }, { once: true, signal });
        },
      );
    };

    thumbs.start();
    // Prints that do not drop have to be there before the photograph is.
    const drops = !window.matchMedia('(prefers-reduced-motion: reduce)').matches && 'WebGL2RenderingContext' in window;
    if (!drops || !('IntersectionObserver' in window)) begin();
    else {
      // The code comes after the pictures. The drawing part starts when the visitor stops
      // here, so that no scroll has to share the page with it.
      Promise.all(layout.prints.map(({ id }) => thumbs.get(id))).then(() => { if (!signal.aborted) load().catch(() => {}); });
      let timer = 0;
      let isHere = false;
      const wait = () => {
        window.clearTimeout(timer);
        if (isHere) timer = window.setTimeout(begin, STILL);
      };
      const observer = new IntersectionObserver((entries) => {
        isHere = entries.at(-1).intersectionRatio >= 0.45;
        wait();
      }, { threshold: [0, 0.45] });
      observer.observe(panel);
      window.addEventListener('scroll', wait, { passive: true, signal });
      signal.addEventListener('abort', () => {
        window.clearTimeout(timer);
        observer.disconnect();
      });
    }
    return () => {
      done.abort();
      thumbs.dispose();
      motionRef.current?.dispose();
    };
  }, [started]);

  return (
    <section className="about-prints print-surface" aria-label="Family photographs" ref={panelRef}>
      <div className="table-canvas-slot" aria-hidden="true" />
      <ul className="photo-table">
        {layout.prints.map((print) => (
          <Print
            print={print}
            key={print.id}
            inert={Boolean(held) && held !== print}
            keys="about-prints-keys"
            pixels={print.pixels}
            style={{ '--paper-w': print.paper[0], '--paper-h': print.paper[1], '--r': `${print.turn}deg` }}
          />
        ))}
      </ul>
      <Hand
        held={held}
        onPutBack={() => motionRef.current?.putBack()}
        caption={held && (
          <p className="table-hand-caption">
            <span>{held.location}</span>
            <span>{held.description}</span>
          </p>
        )}
      >
        Drag to turn it. <Press capital /> beside it to put it down there.
      </Hand>
      <p className="visually-hidden" id="about-prints-keys">
        Enter picks the print up. Arrow keys move it.
      </p>
    </section>
  );
}
