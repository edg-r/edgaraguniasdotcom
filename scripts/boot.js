// Starts the application once the hero photograph is on the screen, or at the first
// sign of a visitor. scripts/prerender.mjs puts this in the page itself, in place of
// the script tag, and fills in its address.
{
  const root = document.getElementById('root');
  const hero = root.querySelector('.story-image-hero');
  const story = root.querySelector('.about-story');
  const signs = ['pointerdown', 'pointermove', 'touchstart', 'wheel', 'scroll', 'keydown', 'hashchange'];
  const mine = new AbortController();
  const listen = (type, run) => addEventListener(type, run, { passive: true, signal: mine.signal });
  let started = false;
  let aim = ''; // the section a link is taking the visitor to
  let smooth;

  const wake = async () => {
    if (started) return;
    started = true;
    try {
      await import('ENTRY');
    } catch {
      started = false; // the next sign tries again
      return;
    }
    mine.abort();
    // The sections take their final heights now, which can move the one aimed at.
    if (aim) document.getElementById(aim.slice(1))?.scrollIntoView({ behavior: smooth ? 'auto' : 'instant' });
  };

  // The hero already leaves with the scroll while the application is on its way.
  const push = () => {
    const progress = Math.min(1, Math.max(0, scrollY / innerHeight));
    story.style.setProperty('--about-progress', progress);
    story.style.setProperty('--about-copy-progress', Math.max(0, (progress - 0.38) / 0.62));
  };

  for (const type of signs) listen(type, wake);
  listen('scroll', push);
  listen('hashchange', () => {
    aim = location.hash;
    smooth = true;
  });
  for (const type of ['wheel', 'touchmove', 'keydown']) listen(type, () => { aim = ''; });

  if (performance.getEntriesByType('navigation')[0]?.type === 'navigate') aim = location.hash;
  const painted = () => requestAnimationFrame(() => requestAnimationFrame(wake));
  if (location.hash || scrollY > 0) wake();
  else if (hero.complete) painted();
  else {
    hero.addEventListener('load', painted, { once: true });
    hero.addEventListener('error', wake, { once: true });
    setTimeout(wake, 5000);
  }
}
