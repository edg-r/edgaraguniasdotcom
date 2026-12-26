import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { measureRows, placeRows } from './workReelSize.js';
import './work-reel.css';

// Work as one large picture with the projects as rows of text beneath it. The row
// at the top is open, and its picture shows. Choosing another row rolls the list up
// until that row is at the top: the rows above it pass under the picture and come
// back in at the bottom. A click on the open row follows its link.
//
// Each row is in the page twice, so it can leave at the top while it arrives at the
// bottom. One critically damped spring drives the rows and the pictures, so a second
// choice takes over from wherever they are.

const SPEED = 9;

const wrap = (n, count) => ((n % count) + count) % count;

export function WorkReel({ projects, Preview, onIntent }) {
  const count = projects.length;
  const screenRef = useRef(null);
  const listRef = useRef(null);
  const chooseRef = useRef(null);
  const [top, setTop] = useState(0);

  useLayoutEffect(() => {
    const screen = screenRef.current;
    const list = listRef.current;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    let rows = measureRows(list);
    // `x` is the row at the top; it only ever counts up.
    const roll = { x: 0, v: 0, goal: 0 };
    const opens = rows.map((_, n) => ({ x: n ? 0 : 1, v: 0, goal: n ? 0 : 1 }));
    // Pictures wait below (1), show (0), and leave over the top (-1).
    const pictures = projects.map((_, i) => ({ x: i ? 1 : 0, v: 0, goal: i ? 1 : 0 }));
    const springs = [roll, ...opens, ...pictures];
    let raf = 0;
    let last = 0;

    const paint = () => {
      placeRows(list, rows, roll.x, roll.goal + count - 1, (n) => opens[n].x);
      pictures.forEach(({ x }, i) => {
        screen.children[i].style.transform = `translate3d(0, ${x * 100}%, 0)`;
      });
    };
    const land = () => {
      cancelAnimationFrame(raf);
      raf = last = 0;
      for (const s of springs) {
        s.x = s.goal;
        s.v = 0;
      }
      paint();
      // The pictures cache their position; a scroll event makes them look again.
      screen.dispatchEvent(new Event('scroll'));
    };
    const tick = (time) => {
      const dt = Math.min(0.034, last ? (time - last) / 1000 : 0.016);
      last = time;
      const decay = Math.exp(-SPEED * dt);
      let busy = false;
      for (const s of springs) {
        const gap = s.x - s.goal;
        const push = (s.v + SPEED * gap) * dt;
        s.x = s.goal + (gap + push) * decay;
        s.v = (s.v - SPEED * push) * decay;
        if (Math.abs(s.x - s.goal) > 0.0008) busy = true;
      }
      if (!busy) {
        land();
        return;
      }
      paint();
      raf = requestAnimationFrame(tick);
    };

    chooseRef.current = (n) => {
      // The row that was pressed is the one that rises, so the focus stays on it.
      roll.goal += wrap(n - roll.goal, 2 * count);
      opens.forEach((o, i) => {
        o.goal = i === n ? 1 : 0;
      });
      pictures.forEach((p, i) => {
        if (i === n % count) {
          if (Math.abs(p.x) > 0.999) {
            p.x = 1;
            p.v = 0;
          }
          p.goal = 0;
        } else if (p.goal === 0) p.goal = -1;
      });
      setTop(n);
      // With many projects on a phone, the picture can be above the screen.
      const above = screen.getBoundingClientRect().top;
      if (above < 0) window.scrollBy({ top: above - 16, behavior: reduce.matches ? 'auto' : 'smooth' });
      if (reduce.matches) land();
      else if (!raf) raf = requestAnimationFrame(tick);
    };

    const measure = () => {
      rows = measureRows(list);
      paint();
    };
    paint();
    window.addEventListener('resize', measure);
    // A picture out of sight would only load as it arrives. Get them all when Work is near.
    const near = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        near.disconnect();
        for (const img of screen.querySelectorAll('img')) {
          img.loading = 'eager';
          img.decode?.().catch(() => {});
        }
      },
      { rootMargin: '100% 0px' },
    );
    near.observe(screen);
    return () => {
      cancelAnimationFrame(raf);
      near.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [projects]);

  return (
    <>
      <div className="work-head">
        <h2 id="work-heading">Research Projects</h2>
        <p className="work-hint">
          <span className="work-hint-mouse">Point at the picture to explore it</span>
          <span className="work-hint-touch">Drag across the picture to explore it</span>
        </p>
      </div>
      <div className="work-screen" ref={screenRef}>
        {projects.map(({ id }, i) => (
          <div className="work-frame" key={id} inert={i !== top % count}>
            <Preview id={id} />
          </div>
        ))}
      </div>
      <div className="work-rows" ref={listRef}>
        {[...projects, ...projects].map((project, n) => (
          <a
            className={n === top ? 'work-row is-open' : 'work-row'}
            href={project.href}
            key={n}
            inert={wrap(n - top, 2 * count) >= count}
            aria-current={n === top ? 'true' : undefined}
            onPointerEnter={() => n === top && onIntent?.(project)}
            onFocus={() => n === top && onIntent?.(project)}
            onClick={(e) => {
              if (n === top || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
              e.preventDefault();
              onIntent?.(project);
              chooseRef.current?.(n);
            }}
          >
            <span className="work-title">
              <span className="work-name">{project.name}</span>
              <time className="work-published">{project.published}</time>
            </span>
            <svg className="work-up" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
              <path d="M8 14V2.5M3 7.5l5-5 5 5" />
            </svg>
            <span className="work-text">
              <span className="work-finding">{project.finding}</span>
              <span className="work-more">
                <span className="work-method">{project.method}</span>
                <span className="work-open">{project.open}</span>
              </span>
            </span>
          </a>
        ))}
      </div>
    </>
  );
}
