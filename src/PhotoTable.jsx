import { useEffect, useRef, useState } from 'preact/hooks';
import './photo-table.css';

// Bottom of the pile first; this is also the order the prints fall in.
// `wide` and `tall` place each print's center for landscape and portrait
// screens: percent across the table, percent down it, and degrees of turn.
const prints = [
  {
    id: 'img-5760',
    wide: [12, 19, -9],
    tall: [25, 11, -7],
    alt: 'A black-and-white photograph of a crenellated stone castle wall',
  },
  {
    id: 'img-4896',
    wide: [54, 17, 4],
    tall: [74, 11, 5],
    alt: 'Sunlight and shadow across a corrugated awning beneath a row of windows',
  },
  {
    id: 'img-0245',
    portrait: true,
    wide: [91, 31, 8],
    tall: [18, 31, 5],
    alt: 'A blurred black-and-white photograph of a couple kissing in a crowd at night',
  },
  {
    id: 'img-5790',
    wide: [33, 82, 7],
    tall: [27, 93, -6],
    alt: 'A suspension bridge across a river at dusk, with two people sitting on the dark shore',
  },
  {
    id: 'img-9576',
    wide: [89, 81, -11],
    tall: [78, 42, 9],
    alt: 'White confetti falling over a crowd, seen from above',
  },
  {
    id: 'img-3320',
    wide: [33, 18, -3],
    tall: [57, 25, -4],
    alt: 'The sun setting behind silhouetted buildings under a web of tram wires',
  },
  {
    id: 'img-6036',
    portrait: true,
    wide: [9, 65, -6],
    tall: [19, 55, -6],
    alt: 'A person walking through an airport hall carrying a jacket and a bag',
  },
  {
    id: 'img-6028',
    wide: [54, 84, -5],
    tall: [26, 70, 6],
    alt: 'A traveler walking past a yellow airport sign for the baggage hall and arrivals, with a light leak on the left of the frame',
  },
  {
    id: 'img-8009',
    wide: [82, 54, -4],
    tall: [50, 41, 3],
    alt: 'A black-and-white photograph of an ornate carved stone pavilion roof seen from below',
  },
  {
    id: 'img-6038',
    wide: [74, 20, 9],
    tall: [75, 60, -5],
    alt: 'A man on a moving walkway holding a folded newspaper behind his back',
  },
  {
    id: 'img-4901',
    wide: [73, 83, 7],
    tall: [76, 92, 7],
    alt: 'A red-and-white traffic mirror on a brick wall reflecting a sunlit street',
  },
  {
    id: 'img-5182',
    portrait: true,
    wide: [45, 52, 5],
    tall: [50, 65, 4],
    alt: 'A windmill beside a canal under a clear pale sky',
  },
  {
    id: 'img-6555',
    wide: [63, 51, -7],
    tall: [36, 82, -4],
    alt: 'A person holding pink cotton candy in front of their face',
  },
  {
    id: 'img-0527',
    wide: [25, 50, 4],
    tall: [76, 75, 5],
    alt: 'A lone rider on horseback crossing a field of yellow wildflowers in front of dark trees',
  },
];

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

// "Click" for a mouse, "tap" for a finger, without knowing which at build time.
function Press({ capital }) {
  return (
    <>
      <span className="for-mouse">{capital ? 'Click' : 'click'}</span>
      <span className="for-touch">{capital ? 'Tap' : 'tap'}</span>
    </>
  );
}

// The motion code owns the classes on the section itself, so its className stays
// fixed here and a render cannot wipe them.
export function PhotoTable() {
  const panelRef = useRef(null);
  const motionRef = useRef(null);
  const near = useNear(panelRef);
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
        motionRef.current = createPhotoTable(panelRef.current, prints, setHeldId);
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
      <div className="photography-intro" inert={Boolean(held)}>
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

      <canvas className="table-canvas" aria-hidden="true" />
      <ul className="photo-table" aria-label="Photographs on a table">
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
