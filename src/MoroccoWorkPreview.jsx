import { useEffect, useRef } from 'preact/hooks';
import './morocco-preview.css';

// Interactive picture for the Morocco study: satellite land cover over the global
// irrigation map, with a line between them that follows the pointer or a finger.
// At rest the line stands in the oases of Zagora, so both maps show the finding.
const REST = 0.7;

export function MoroccoWorkPreview() {
  const rootRef = useRef(null);

  useEffect(() => {
    const root = rootRef.current;
    const range = root.querySelector('input');
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    let goal = REST;
    let now = REST;
    let raf = 0;
    let last = 0;

    const tick = (time) => {
      const dt = Math.min(0.05, last ? (time - last) / 1000 : 0.016);
      last = time;
      now += (goal - now) * (1 - Math.exp(-dt * 18));
      if (reduce.matches || Math.abs(goal - now) < 0.0005) {
        now = goal;
        raf = last = 0;
      } else raf = requestAnimationFrame(tick);
      root.style.setProperty('--reveal', now.toFixed(4));
    };
    const show = (share) => {
      goal = Math.min(0.985, Math.max(0.015, share));
      range.value = goal * 100;
      if (!raf) raf = requestAnimationFrame(tick);
    };
    // Only the sides count, and they do not move with the page or the pictures.
    let box = null;
    const forget = () => {
      box = null;
    };
    const onPointer = (e) => {
      box ??= root.getBoundingClientRect();
      show((e.clientX - box.left) / box.width);
    };
    const onRange = () => show(range.value / 100);

    root.addEventListener('pointermove', onPointer);
    root.addEventListener('pointerdown', onPointer);
    range.addEventListener('input', onRange);
    window.addEventListener('resize', forget);
    return () => {
      cancelAnimationFrame(raf);
      root.removeEventListener('pointermove', onPointer);
      root.removeEventListener('pointerdown', onPointer);
      range.removeEventListener('input', onRange);
      window.removeEventListener('resize', forget);
    };
  }, []);

  return (
    <span className="mo-preview" ref={rootRef}>
      <img
        loading="lazy"
        src="/morocco-groundwater/assets/final/se_gmia.jpg"
        alt="Global irrigation map of southeastern Morocco, nearly blank"
        width="1440"
        height="1184"
        decoding="async"
        draggable={false}
      />
      <img
        className="mo-satellite"
        loading="lazy"
        src="/morocco-groundwater/assets/final/se_lc.jpg"
        alt="Satellite land cover of the same area, with oases and farmland"
        width="1440"
        height="1184"
        decoding="async"
        draggable={false}
      />
      <span className="mo-line" aria-hidden="true" />
      <span className="mo-tag mo-tag-left">10m Satellite 2024</span>
      <span className="mo-tag mo-tag-right">Global map 2023/24</span>
      <input type="range" min="0" max="100" defaultValue={REST * 100} aria-label="Compare the satellite with the global map" />
    </span>
  );
}
