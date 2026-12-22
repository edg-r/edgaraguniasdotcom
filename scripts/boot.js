// Starts the application once the hero photograph is on the screen, or at the first
// sign of a visitor. scripts/prerender.mjs puts this in the page itself, in place of
// the script tag, and fills in the address as ENTRY.
import { closedHeight } from '../src/mosaicSize.js';

const root = document.getElementById('root');
const hero = root.querySelector('.story-image-hero');
const story = root.querySelector('.about-story');
const mosaic = root.querySelector('.mosaic');
const mine = new AbortController();
const listen = (type, run) => addEventListener(type, run, { passive: true, signal: mine.signal });
let started = false;

// Every section has its final height before the page is first laid out. Then a link to a
// section, and the browser putting a returning visitor back where they were, need no help.
const settle = () => { mosaic.style.height = `${closedHeight(mosaic)}px`; };
settle();
listen('resize', settle);

const wake = async () => {
  if (started) return;
  started = true;
  try {
    await import(ENTRY);
    mine.abort();
  } catch {
    started = false; // the next sign tries again
  }
};

// The hero already leaves with the scroll while the application is on its way.
const push = () => {
  const progress = Math.min(1, Math.max(0, scrollY / innerHeight));
  story.style.setProperty('--about-progress', progress);
  story.style.setProperty('--about-copy-progress', Math.max(0, (progress - 0.38) / 0.62));
};

for (const type of ['pointerdown', 'pointermove', 'touchstart', 'wheel', 'scroll', 'keydown', 'hashchange']) listen(type, wake);
listen('scroll', push);

const painted = () => requestAnimationFrame(() => requestAnimationFrame(wake));
if (location.hash || scrollY > 0) wake();
else if (hero.complete) painted();
else {
  hero.addEventListener('load', painted, { once: true });
  hero.addEventListener('error', wake, { once: true });
  setTimeout(wake, 5000);
}
