import { useEffect, useRef, useState } from 'preact/hooks';
import './tidepool-preview.css';

// Interactive preview for the Tidepool Work card: Tidepool's own pool and
// creatures, one creature for about every 30 listings of its kind. Counts come
// from the published data at build time (vite.config.mjs).
const COUNTS = __TIDEPOOL_COUNTS__;
const PER_CREATURE = 30;
export const TIDEPOOL_TOTAL = Object.values(COUNTS).reduce((sum, n) => sum + n, 0);

const VIEW_W = 1120;
const VIEW_H = 700;
const SIZE = 84;
const HYSTERESIS = 18;

const ring = (n, from = 0) => Array.from({ length: n }, (_, i) => from + (i * 360) / n);

// Drawings match the <symbol>s in Tidepool's index.html, in its night colors.
const KINDS = [
  {
    id: 'stipended-role',
    label: 'Stipended roles',
    spots: [[925, 385], [845, 420], [1003, 420], [888, 500], [970, 498], [852, 583], [932, 580], [1010, 574], [770, 400], [785, 590]],
    art: (
      <>
        <g fill="#4C5D8E">
          <path d="M10 40C5 33 8 17 17 10c4-3 7 0 6 4-2 9-4 19-8 26-1.5 2-3.6 2-5 0z" />
          <path d="M24 43c-3-8 0-24 9-31 4-3 7 0 6 4-2 8-5 20-10 27-1.6 2-4 2-5 0z" />
          <path d="M33 44c0-7 3-15 8-18 3-2 5 1 4 4-1.5 5-4 11-8 14-1.7 1.4-4 1.4-4 0z" />
        </g>
        <path
          d="M11.5 37c-2-6 0-15 6-22M26 40c-1-7 2-17 8-24M35.5 41c0-4 2-9 6-12"
          fill="none"
          stroke="#A2B3E6"
          stroke-width="1.6"
          stroke-linecap="round"
        />
      </>
    ),
  },
  {
    id: 'scholarship',
    label: 'Scholarships',
    spots: [[560, 372], [476, 335], [505, 432], [598, 462], [530, 520], [625, 555], [700, 492], [655, 385], [705, 585]],
    art: (
      <>
        <path d="M17 39.5 24 41l7-1.5-.8 5.5H17.8z" fill="#B06A57" />
        <path
          d="M24 41C14 38.5 5.5 27 7.5 16.5 10.5 7 37.5 7 40.5 16.5 42.5 27 34 38.5 24 41z"
          fill="#E9C4B1"
          stroke="#B06A57"
          stroke-width="1.4"
        />
        <path
          d="M24 40 10 19M24 40 14.5 13.5M24 40 20 11M24 40V10.5M24 40 28 11M24 40 33.5 13.5M24 40 38 19"
          fill="none"
          stroke="#B06A57"
          stroke-width="1.6"
          stroke-linecap="round"
        />
      </>
    ),
  },
  {
    id: 'fellowship',
    label: 'Fellowships',
    spots: [[205, 120], [298, 98], [232, 222], [150, 262], [330, 222]],
    art: (
      <>
        <polygon
          points="24,7 28.4,18.9 41.1,19.4 31.1,27.3 34.6,39.6 24,32.5 13.4,39.6 16.9,27.3 6.9,19.4 19.6,18.9"
          fill="#DB923C"
          stroke="#DB923C"
          stroke-width="5.5"
          stroke-linejoin="round"
        />
        <g fill="#F5C46F">
          {ring(5).map((a) => (
            <g transform={`rotate(${a} 24 25)`}>
              <circle cx="24" cy="17" r="1.5" />
              <circle cx="24" cy="11.6" r="1.2" />
            </g>
          ))}
        </g>
        <circle cx="24" cy="25" r="3.2" fill="#A65A1A" />
      </>
    ),
  },
  {
    id: 'award',
    label: 'Awards',
    spots: [[655, 262], [745, 300], [590, 235]],
    art: (
      <>
        <g stroke="#8B5BB3" stroke-width="2.2" stroke-linecap="round">
          {ring(16).map((a) => (
            <path d="M24 13V3" transform={`rotate(${a} 24 24)`} />
          ))}
        </g>
        <circle cx="24" cy="24" r="12" fill="#8B5BB3" />
        <circle cx="20" cy="20" r="4.5" fill="#CBA6F0" opacity=".6" />
        <g fill="#CBA6F0" opacity=".85">
          <circle cx="24" cy="24" r="1.3" />
          <circle cx="29" cy="22" r="1" />
          <circle cx="27" cy="29" r="1" />
          <circle cx="20" cy="28" r="1" />
        </g>
      </>
    ),
  },
  {
    id: 'travel-funding',
    label: 'Travel funding',
    spots: [[690, 112], [610, 105], [765, 165]],
    art: (
      <>
        <path d="M14 33l-6 6M17 36l-4 7M21 37l-1 7" stroke="#D9603F" stroke-width="2" stroke-linecap="round" />
        <g fill="#D9603F">
          <ellipse cx="17" cy="31" rx="8" ry="6" />
          <ellipse cx="8.5" cy="33" rx="4.6" ry="3.6" />
          <ellipse cx="11" cy="38.5" rx="3.6" ry="2.8" />
        </g>
        <path d="M14 27l-3-6M17 26.5l-1-6.5" stroke="#10181B" stroke-width="1.6" stroke-linecap="round" />
        <circle cx="11" cy="20.5" r="1.8" fill="#10181B" />
        <circle cx="16" cy="19.8" r="1.8" fill="#10181B" />
        <circle cx="30" cy="22" r="14" fill="#D9C6A2" />
        <path
          d="M30 22a2.5 2.5 0 1 1 3 2.4 6 6 0 1 1-8.5-6.6A9.5 9.5 0 1 1 22 33"
          fill="none"
          stroke="#8F7148"
          stroke-width="2.4"
          stroke-linecap="round"
        />
      </>
    ),
  },
  {
    id: 'research-program',
    label: 'Paid research programs',
    spots: [[470, 150], [545, 130], [430, 235]],
    art: (
      <>
        <path
          d="M15 26c-4 4-9 6-9 11 0 3 4 3 4 0M20 29c-1 5-5 8-4 12 1 2.5 4 1.5 3-1M28 29c1 5 5 8 4 12-1 2.5-4 1.5-3-1M33 26c4 4 9 6 9 11 0 3-4 3-4 0M24 30v12"
          fill="none"
          stroke="#DD6F87"
          stroke-width="4.2"
          stroke-linecap="round"
        />
        <path d="M24 4c7.5 0 12 5.5 12 12.5S31 30 24 30 12 23.5 12 16.5 16.5 4 24 4z" fill="#DD6F87" />
        <ellipse cx="20" cy="9.5" rx="3" ry="2" fill="#F5B9C5" opacity=".7" />
        <g fill="#fff">
          <circle cx="19.5" cy="18.5" r="2.6" />
          <circle cx="28.5" cy="18.5" r="2.6" />
        </g>
        <g fill="#1F2733">
          <circle cx="20" cy="19" r="1.3" />
          <circle cx="29" cy="19" r="1.3" />
        </g>
      </>
    ),
  },
  {
    id: 'grant',
    label: 'Grants',
    spots: [[880, 160], [965, 215], [870, 250]],
    art: (
      <>
        <g fill="#4F9E62">
          {ring(12).map((a) => (
            <ellipse cx="24" cy="9" rx="3.4" ry="7.5" transform={`rotate(${a} 24 24)`} />
          ))}
        </g>
        <g fill="#9ED6A0">
          {ring(8).map((a) => (
            <circle cx="24" cy="3.6" r="1.6" transform={`rotate(${a} 24 24)`} />
          ))}
          <circle cx="24" cy="24" r="10" />
        </g>
        <circle cx="24" cy="24" r="6" fill="#4F9E62" opacity=".55" />
        <ellipse cx="24" cy="24" rx="3.4" ry="1.8" fill="#E58A9C" />
      </>
    ),
  },
]
  .filter((kind) => COUNTS[kind.id])
  .map((kind) => ({
    ...kind,
    count: COUNTS[kind.id],
    spots: kind.spots.slice(0, Math.max(1, Math.round(COUNTS[kind.id] / PER_CREATURE))),
  }));

function nearestKind(x, y, current) {
  let best = -1;
  let bestD = Infinity;
  let held = Infinity;
  KINDS.forEach(({ spots }, i) => {
    for (const [sx, sy] of spots) {
      const d = Math.hypot(sx - x, sy - y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
      if (i === current) held = Math.min(held, d);
    }
  });
  return held - bestD < HYSTERESIS ? current : best;
}

export function TidepoolWorkPreview() {
  const rootRef = useRef(null);
  const [active, setActive] = useState(-1);

  useEffect(() => {
    const root = rootRef.current;
    const card = root.closest('a');
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const noHover = window.matchMedia('(hover: none)');
    let visible = false;
    let tour = 0;
    let step = 0;

    const onMove = (e) => {
      if (e.pointerType === 'touch') return;
      stopTour();
      const box = root.getBoundingClientRect();
      // The picture covers the frame, so a tall frame crops its sides.
      const scale = Math.max(box.width / VIEW_W, box.height / VIEW_H);
      const x = (e.clientX - box.left - box.width / 2) / scale + VIEW_W / 2;
      const y = (e.clientY - box.top - box.height / 2) / scale + VIEW_H / 2;
      setActive((current) => nearestKind(x, y, current));
    };

    // Touch and keyboard have no pointer, so they get a slow tour of the kinds.
    const updateTour = () => {
      const wanted = visible && !reduce.matches && (noHover.matches || card.matches(':focus-visible'));
      if (!wanted) stopTour();
      else if (!tour) {
        tour = window.setInterval(() => {
          const slot = step % (KINDS.length + 1);
          step += 1;
          setActive(slot === KINDS.length ? -1 : slot);
        }, 2600);
      }
    };
    function stopTour() {
      window.clearInterval(tour);
      tour = 0;
    }
    const rest = (e) => {
      if (e.pointerType === 'touch') return;
      setActive(-1);
      updateTour();
    };

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      updateTour();
    });
    observer.observe(root);
    root.addEventListener('pointermove', onMove);
    root.addEventListener('pointerleave', rest);
    card.addEventListener('focusin', updateTour);
    card.addEventListener('focusout', rest);
    return () => {
      stopTour();
      observer.disconnect();
      root.removeEventListener('pointermove', onMove);
      root.removeEventListener('pointerleave', rest);
      card.removeEventListener('focusin', updateTour);
      card.removeEventListener('focusout', rest);
    };
  }, []);

  const kind = KINDS[active];
  return (
    <span className={`tp-preview${kind ? ' has-active' : ''}`} ref={rootRef}>
      <img
        loading="lazy"
        src="/images/work-tidepool-pool.webp"
        alt=""
        width={VIEW_W}
        height={VIEW_H}
        decoding="async"
      />
      <svg
        className="tp-life"
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        focusable="false"
      >
        {KINDS.map(({ id, spots, art }, i) => (
          <g key={id} className={`tp-kind${i === active ? ' is-on' : ''}`}>
            {spots.map(([x, y], n) => (
              <g transform={`translate(${x} ${y})`}>
                <circle className="tp-ring" r={SIZE * 0.62} style={`--i:${n}`} />
                <g className="tp-creature">
                  <g
                    transform={`rotate(${((n * 47 + i * 31) % 50) - 25}) scale(${SIZE / 48}) translate(-24 -24)`}
                  >
                    {art}
                  </g>
                </g>
              </g>
            ))}
          </g>
        ))}
      </svg>
      <span className="tp-hud">
        <span className="tp-hud-kicker">{kind ? kind.label : 'UC San Diego student funding'}</span>
        <span className="tp-hud-value">{kind ? kind.count : TIDEPOOL_TOTAL}</span>
        <span className="tp-hud-meta">
          {kind ? `of ${TIDEPOOL_TOTAL} listings` : `listings, about ${PER_CREATURE} per creature`}
        </span>
      </span>
    </span>
  );
}
