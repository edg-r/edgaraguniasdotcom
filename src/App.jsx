import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { AboutPrints } from './AboutPrints.jsx';
import { JapanWorkPreview } from './JapanWorkPreview.jsx';
import { MoroccoWorkPreview } from './MoroccoWorkPreview.jsx';
import { PhotoTable } from './PhotoTable.jsx';
import { TIDEPOOL_TOTAL, TidepoolWorkPreview } from './TidepoolWorkPreview.jsx';
import { WorkReel } from './WorkReel.jsx';

const navItems = [
  { href: '#about', label: 'About Me', className: 'nav-about' },
  { href: '#work', label: 'Research Projects', className: 'nav-secondary' },
  { href: '#career', label: 'Resume', className: 'nav-secondary' },
  { href: '#photography', label: 'Photography', className: 'nav-secondary' },
];

// Add a project here and it appears in the Work section. Its picture goes in WorkPreview.
const workProjects = [
  {
    id: 'japan',
    name: 'Japanese Investment in the U.S.',
    finding:
      'No agency publishes the value of Japanese investment by state. I\u00a0documented $331.8\u00a0billion of it.',
    method:
      '352 investment events in 43 states and Washington, D.C., 2014 to 2026, built from primary filings, company releases, and state records.',
    open: 'Open the map',
    published: 'Published Nov 5, 2026',
    href: '/japan-us-investment-map/',
  },
  {
    id: 'morocco',
    name: 'Desert Power: Water Scarcity in Morocco',
    finding: 'Satellite imagery shows desert farmland that the global irrigation map leaves nearly blank.',
    method:
      'Mapped farmland far from rivers and canals, a likely sign of groundwater pumping, with 10-meter satellite land cover.',
    open: 'Read the study',
    published: 'Published Dec 10, 2026',
    href: '/morocco-groundwater/',
  },
  {
    id: 'tidepool',
    name: 'Tidepool: Hidden Funding at UC San Diego',
    finding: `${TIDEPOOL_TOTAL} paid opportunities at UC San Diego, gathered from scattered pages into one place.`,
    method:
      'A structured dataset linked to official pages, with deadline calendars and a server that lets Claude, ChatGPT, and Cursor query it.',
    open: 'Open Tidepool',
    published: 'Published Dec 8, 2026',
    href: '/tidepool/',
  },
];

function WorkPreview({ id }) {
  if (id === 'japan') return <JapanWorkPreview />;
  if (id === 'tidepool') return <TidepoolWorkPreview />;
  return <MoroccoWorkPreview />;
}

const prefetched = new Set();
// Morocco embeds its styles and script in the document.
const projectAssets = { japan: __JAPAN_ASSETS__, tidepool: ['styles.css', 'app.js'] };

function prefetchProject({ href, id }) {
  if (prefetched.has(href) || navigator.connection?.saveData) return;
  prefetched.add(href);
  for (const asset of ['', ...(projectAssets[id] ?? [])]) {
    const link = document.createElement('link');
    link.rel = 'prefetch';
    link.href = href + asset;
    document.head.append(link);
  }
}

const aboutCopy = [
  'As the thankful son of a career US Navy veteran and a migration policy analyst, I have lived more of my life outside of the US than inside. Growing up in Italy, Thailand, the Philippines, and the Netherlands, I attended international schools with just about every possible nationality, ethnicity, religious background, and socioeconomic status. That has given me a unique perspective on my place, and more importantly the United States’ place, in geopolitics.',
  'At the University of Amsterdam I studied Sociology, putting academic names to cultural experiences I had grown up learning intuitively. I trained in mixed methods and joined the Interdisciplinary Honours and Talent Programme. I also crossed town to Vrije Universiteit Amsterdam for a minor in Economics, where my final paper looked at what corruption costs an economy.',
  <>
    My bachelor’s thesis, <em>Scripted Justice</em>, asked whether <em>Law &amp; Order</em> changed how
    it showed police force after Rodney King. I coded 60 episodes by hand and ran the statistics, and
    the answer surprised me: the level of force didn’t significantly change. A character’s sex and
    socioeconomic status mattered far more.
  </>,
  'Now I am a Master of International Affairs candidate at UC San Diego’s School of Global Policy and Strategy, specializing in Southeast Asia, a region I once called home. My coursework pairs security, from Korean Security to Foundations of Strategic Studies, with quantitative methods and Geographic Information Systems (GIS). I use those tools to ask questions I care about, like where Japanese investment lands in the US and what satellite images can tell us about disappearing water in Morocco.',
];

// The story photographs fill the viewport with `object-fit: cover`, so on a
// screen narrower than the 3:2 frame the picture is sized by height instead.
// A phone held upright takes a crop of just the part it shows, and one on its side
// one fixed file; the preload in index.html mirrors these rules. Until the
// photograph can be painted, a tiny blurred copy of it stands in its place.
function StoryImage({ name, className, alt, fetchPriority }) {
  const imageRef = useRef(null);
  const [isShown, setIsShown] = useState(false);
  useEffect(() => {
    const image = imageRef.current;
    let frame = 0;
    // Two frames on, the photograph is on the screen and covers the copy.
    const cover = () => {
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => setIsShown(true));
      });
    };
    const decode = () => image.decode().then(cover, cover);
    if (image.complete && image.naturalWidth) decode();
    else image.addEventListener('load', decode, { once: true });
    return () => {
      image.removeEventListener('load', decode);
      cancelAnimationFrame(frame);
    };
  }, []);
  return (
    <picture className={isShown ? undefined : `is-coming is-coming-${name}`}>
      <source
        media="(max-width: 600px) and (max-aspect-ratio: 3/4)"
        srcSet={`/images/${name}-tall-850.webp 638w, /images/${name}-tall-1280.webp 960w`}
        sizes="75vh"
      />
      <source media="(max-width: 600px)" srcSet={`/images/${name}-1920.webp`} />
      <img
        ref={imageRef}
        loading={fetchPriority === 'high' ? 'eager' : 'lazy'}
        className={className}
        src={`/images/${name}-1600.webp`}
        srcSet={`/images/${name}-1600.webp 1600w, /images/${name}-2400.webp 2400w`}
        sizes="(max-aspect-ratio: 3/2) 151vh, 100vw"
        alt={alt}
        decoding={fetchPriority === 'high' ? 'auto' : 'async'}
        fetchPriority={fetchPriority}
      />
    </picture>
  );
}

// Cache the card's resting box, in page coordinates to account for scrolling.
function pointerBox(element) {
  let box;
  const invalidate = () => { box = null; };
  window.addEventListener('resize', invalidate);
  const observer = window.ResizeObserver && new ResizeObserver(invalidate);
  observer?.observe(element);
  return {
    read() {
      if (!box) {
        const { left, top, width, height } = element.getBoundingClientRect();
        box = { left, top: top + window.scrollY, width, height };
      }
      return box;
    },
    dispose() {
      observer?.disconnect();
      window.removeEventListener('resize', invalidate);
    },
  };
}

function observeOnScreen(element, onChange) {
  if (!('IntersectionObserver' in window)) {
    onChange(true);
    return () => {};
  }

  const observer = new IntersectionObserver(([entry]) => onChange(entry.isIntersecting));
  observer.observe(element);
  return () => observer.disconnect();
}

// The scroll position is written straight to the story element's custom
// properties once per frame. Component state only changes when the story crosses
// a threshold, so scrolling never re-renders the page.
function useAboutProgress(storyRef, motion) {
  const [isCopyInteractive, setIsCopyInteractive] = useState(false);
  const motionRef = useRef(motion);
  const updateRef = useRef(null);

  useLayoutEffect(() => {
    const story = storyRef.current;
    if (!story) return undefined;

    let frame = 0;

    const setProperty = (name, value) => {
      if (value === undefined) {
        story.style.removeProperty(name);
      } else {
        story.style.setProperty(name, value);
      }
    };

    let previousProgress;
    let previousMotion;
    const update = () => {
      frame = 0;
      const { nameFontSize, nameScaleEnd, aboutFontSize, aboutLabelWidth, scaleEnd } =
        motionRef.current;
      const distance = Math.max(window.innerHeight, 1);
      const progress = Math.min(1, Math.max(0, window.scrollY / distance));
      if (progress === previousProgress && previousMotion === motionRef.current) return;
      previousProgress = progress;
      previousMotion = motionRef.current;
      const copyProgress = Math.min(1, Math.max(0, (progress - 0.38) / 0.62));

      setProperty('--about-progress', String(progress));
      setProperty('--about-copy-progress', String(copyProgress));
      setProperty(
        '--name-font-size',
        nameFontSize ? `${nameFontSize * (1 - progress * (1 - nameScaleEnd))}px` : undefined,
      );
      setProperty(
        '--about-link-font-size',
        aboutFontSize ? `${aboutFontSize * (1 + progress * (scaleEnd - 1))}px` : undefined,
      );
      setProperty(
        '--about-link-label-width',
        aboutLabelWidth ? `${aboutLabelWidth * (1 + progress * (scaleEnd - 1))}px` : undefined,
      );

      setIsCopyInteractive(copyProgress > 0.5);
    };

    const handleScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };

    updateRef.current = update;
    update();
    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', update);

    return () => {
      updateRef.current = null;
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', update);
    };
  }, [storyRef]);

  useLayoutEffect(() => {
    motionRef.current = motion;
    updateRef.current?.();
  }, [motion]);

  return { isCopyInteractive };
}

function useAboutLinkMotion() {
  const [motion, setMotion] = useState({
    dx: 0,
    dy: 0,
    scaleEnd: 1,
    nameScaleEnd: 1,
    nameFontSize: 0,
    aboutFontSize: 0,
    aboutLinkWidth: 0,
    aboutLinkHeight: 0,
    aboutLabelWidth: 0,
    headingHeight: 0,
    lockupLeft: 0,
  });

  useLayoutEffect(() => {
    const measure = () => {
      const story = document.querySelector('.about-story');
      const aboutLink = document.querySelector('.nav-about');
      const aboutLabel = document.querySelector('.nav-label');
      const comma = document.querySelector('.nav-comma');
      const heading = document.querySelector('h1');
      const name = document.querySelector('.name-link');
      const target = document.querySelector('.about-target');

      if (!story || !aboutLink || !aboutLabel || !comma || !heading || !name || !target) {
        return;
      }

      // Measure the two elements in their starting geometry. This temporarily
      // removes the scroll-driven transforms and measured output variables so
      // a refresh at #about or a return from Career cannot turn the current
      // end state into the next starting state.
      const previousHeadingTransform = heading.style.transform;
      const previousAboutTransform = aboutLink.style.transform;
      const previousHeadingFontSize = heading.style.fontSize;
      const previousAboutFontSize = aboutLink.style.fontSize;
      const measuredStyleProperties = [
        '--name-font-size',
        '--name-layout-height',
        '--about-link-font-size',
        '--about-link-width',
        '--about-link-height',
        '--about-link-label-width',
      ];
      const previousMeasuredStyles = measuredStyleProperties.map((property) => [
        property,
        story.style.getPropertyValue(property),
      ]);

      heading.style.transform = 'none';
      aboutLink.style.transform = 'none';
      measuredStyleProperties.forEach((property) => story.style.removeProperty(property));

      try {
        const aboutRect = aboutLink.getBoundingClientRect();
        const aboutLabelRange = document.createRange();
        const nameRange = document.createRange();
        aboutLabelRange.selectNodeContents(aboutLabel);
        nameRange.selectNodeContents(name);

        const aboutLabelRect = aboutLabelRange.getBoundingClientRect();
        const commaRect = comma.getBoundingClientRect();
        const nameRect = nameRange.getBoundingClientRect();
        const headingRect = heading.getBoundingClientRect();
        const targetRect = target.getBoundingClientRect();
        const headingFontSize = Number.parseFloat(getComputedStyle(heading).fontSize);
        const aboutFontSize = Number.parseFloat(getComputedStyle(aboutLink).fontSize);
        const nameScaleEnd = Number.parseFloat(
          getComputedStyle(story).getPropertyValue('--name-scale-end'),
        );
        const linkScaleEnd = (headingFontSize * nameScaleEnd) / aboutFontSize;
        const finalNameWidth = nameRect.width * nameScaleEnd;
        const finalAboutWidth = (aboutLabelRect.width + commaRect.width) * linkScaleEnd;
        const finalGap = headingFontSize * nameScaleEnd * 0.25;
        const targetLeft = nameRect.right - finalNameWidth - finalGap - finalAboutWidth;

        // Use the actual end-state font sizes when finding the text baselines.
        // Scaling the starting range offsets is close, but font metrics shift the
        // rendered text by a fractional pixel at the final scroll position.
        heading.style.fontSize = `${headingFontSize * nameScaleEnd}px`;
        aboutLink.style.fontSize = `${aboutFontSize * linkScaleEnd}px`;

        const finalNameRange = document.createRange();
        const finalAboutLabelRange = document.createRange();
        finalNameRange.selectNodeContents(name);
        finalAboutLabelRange.selectNodeContents(aboutLabel);

        const finalHeadingRect = heading.getBoundingClientRect();
        const finalAboutRect = aboutLink.getBoundingClientRect();
        const finalNameTopOffset = finalNameRange.getBoundingClientRect().top - finalHeadingRect.top;
        const finalAboutTopOffset =
          finalAboutLabelRange.getBoundingClientRect().top - finalAboutRect.top;
        const targetTop = targetRect.top + finalNameTopOffset - finalAboutTopOffset;

        setMotion({
          dx: targetLeft - aboutRect.left,
          dy: targetTop - aboutRect.top,
          scaleEnd: linkScaleEnd,
          nameScaleEnd,
          nameFontSize: headingFontSize,
          aboutFontSize,
          aboutLinkWidth: aboutRect.width,
          aboutLinkHeight: aboutRect.height,
          aboutLabelWidth: aboutLabelRect.width,
          headingHeight: headingRect.height,
          lockupLeft: targetLeft,
        });
      } finally {
        heading.style.transform = previousHeadingTransform;
        aboutLink.style.transform = previousAboutTransform;
        heading.style.fontSize = previousHeadingFontSize;
        aboutLink.style.fontSize = previousAboutFontSize;
        previousMeasuredStyles.forEach(([property, value]) => {
          if (value) {
            story.style.setProperty(property, value);
          } else {
            story.style.removeProperty(property);
          }
        });
      }
    };

    measure();

    window.addEventListener('resize', measure);

    return () => {
      window.removeEventListener('resize', measure);
    };
  }, []);

  return motion;
}

function useResumeTilt() {
  const resumeRef = useRef(null);

  useEffect(() => {
    const resume = resumeRef.current;
    if (!resume) return undefined;

    const hasFinePointer = window.matchMedia?.('(pointer: fine)').matches ?? true;
    const prefersReducedMotion = window.matchMedia?.(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    if (!hasFinePointer || prefersReducedMotion) return undefined;

    let frame = 0;
    let lastFrameTime = 0;
    let currentRotateX = 0;
    let currentRotateY = 0;
    let targetRotateX = 0;
    let targetRotateY = 0;
    let isOnScreen = false;
    const bounds = pointerBox(resume);
    // Ease toward the pointer by elapsed time rather than by frame count, so
    // the card settles at the same pace on 60Hz and 120Hz displays. The time
    // constant matches the original 14%-per-frame easing at 60Hz.
    const applyTilt = (now) => {
      frame = 0;
      const elapsed = lastFrameTime ? Math.min(now - lastFrameTime, 64) : 1000 / 60;
      const ease = 1 - Math.exp(-elapsed / 110.5);
      lastFrameTime = now;
      currentRotateX += (targetRotateX - currentRotateX) * ease;
      currentRotateY += (targetRotateY - currentRotateY) * ease;
      resume.style.setProperty('--resume-rotate-x', `${currentRotateX}deg`);
      resume.style.setProperty('--resume-rotate-y', `${currentRotateY}deg`);

      if (
        Math.abs(targetRotateX - currentRotateX) > 0.01 ||
        Math.abs(targetRotateY - currentRotateY) > 0.01
      ) {
        frame = window.requestAnimationFrame(applyTilt);
      } else {
        lastFrameTime = 0;
      }
    };

    const scheduleTilt = () => {
      if (isOnScreen && !frame) frame = window.requestAnimationFrame(applyTilt);
    };

    const stopObserving = observeOnScreen(resume, (visible) => {
      isOnScreen = visible;
      if (!visible) {
        window.cancelAnimationFrame(frame);
        frame = lastFrameTime = 0;
      } else {
        scheduleTilt();
      }
    });

    const handlePointerMove = (event) => {
      if (!isOnScreen) return;
      const rect = bounds.read();
      const x = (event.clientX - (rect.left + rect.width / 2)) / (rect.width / 2 || 1);
      const y = (event.pageY - (rect.top + rect.height / 2)) / (rect.height / 2 || 1);
      targetRotateX = Math.max(-7, Math.min(7, y * -7));
      targetRotateY = Math.max(-9, Math.min(9, x * 9));
      scheduleTilt();
    };

    const resetTilt = () => {
      targetRotateX = 0;
      targetRotateY = 0;
      scheduleTilt();
    };

    // Keep the card responsive to the pointer across the whole viewport while
    // the Career section is visible, rather than only while the pointer is
    // directly over the card.
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerleave', resetTilt);
    window.addEventListener('blur', resetTilt);

    return () => {
      bounds.dispose();
      stopObserving();
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerleave', resetTilt);
      window.removeEventListener('blur', resetTilt);
    };
  }, []);

  return resumeRef;
}

// Native lazy loading alone fetches the invisible portrait, deck and resume at the
// top. The first scroll, or reaching for the About link, starts what About needs,
// and Career starts a viewport before it appears.
function useStoryAssets() {
  const [started, setStarted] = useState(false);
  const [careerNear, setCareerNear] = useState(false);
  useLayoutEffect(() => {
    const intent = new AbortController();
    const start = () => {
      setStarted(true);
      intent.abort();
    };
    const onScroll = () => { if (window.scrollY > 0) start(); };
    const once = { passive: true, signal: intent.signal };
    window.addEventListener('scroll', onScroll, once);
    for (const type of ['pointerenter', 'touchstart', 'focus']) {
      document.querySelector('.nav-about').addEventListener(type, start, once);
    }
    onScroll();
    let observer;
    if ('IntersectionObserver' in window) {
      observer = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        setCareerNear(true);
        observer.disconnect();
      }, { rootMargin: Math.round(window.innerHeight * 0.85) + 'px 0px' });
      observer.observe(document.getElementById('career'));
    } else {
      setCareerNear(true);
    }
    return () => {
      intent.abort();
      observer?.disconnect();
    };
  }, []);
  return { started, careerNear };
}

const STILL = 700; // ms without a scroll or a pointer move, after which every tilt has settled

// The resume is a vector picture of thousands of letters, and the browser stops for a
// moment to unpack it. It is fetched when Career is near but unpacked only while the
// visitor holds still, so that no movement stutters; or, if there was no such moment,
// once the card is on the screen.
function useResumePicture(careerNear, cardRef) {
  const [src, setSrc] = useState(undefined);
  useEffect(() => {
    if (!careerNear) return undefined;
    const address = '/images/edgar-resume-2027.svg';
    const done = new AbortController();
    const { signal } = done;
    let timer = 0;
    let url;
    const show = () => {
      if (document.querySelector('.is-raining')) { // not while prints fall
        wait();
        return;
      }
      setSrc(url ?? address);
      stop();
    };
    const wait = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(show, STILL);
    };
    let stopWatching = () => {};
    const stop = () => {
      window.clearTimeout(timer);
      stopWatching();
      done.abort();
    };
    fetch(address, { priority: 'low', signal })
      .then((answer) => (answer.ok ? answer.blob() : Promise.reject(answer)))
      .then((file) => { url = URL.createObjectURL(file); })
      .catch(() => {}) // the picture element tries for itself
      .then(() => {
        if (signal.aborted) return;
        for (const type of ['scroll', 'pointermove', 'wheel', 'touchmove']) {
          window.addEventListener(type, wait, { passive: true, signal });
        }
        wait();
        stopWatching = observeOnScreen(cardRef.current, (visible) => { if (visible) show(); });
      });
    return stop;
  }, [careerNear]);
  return src;
}

export function App() {
  const { started, careerNear } = useStoryAssets();
  const storyRef = useRef(null);
  const aboutLinkMotion = useAboutLinkMotion();
  const { isCopyInteractive } = useAboutProgress(storyRef, aboutLinkMotion);
  const lockupRef = useRef(0);
  lockupRef.current = aboutLinkMotion.lockupLeft;
  const [isHolding, setIsHolding] = useState(false); // an About print, up in front of the words
  const resumeCardRef = useResumeTilt();
  const resumePicture = useResumePicture(careerNear, resumeCardRef);
  return (
    <main className="site-shell" id="top">
      <div
        className="about-story"
        ref={storyRef}
        style={{
          '--about-link-dx': `${aboutLinkMotion.dx}px`,
          '--about-link-dy': `${aboutLinkMotion.dy}px`,
          '--name-layout-height': aboutLinkMotion.headingHeight
            ? `${aboutLinkMotion.headingHeight}px`
            : undefined,
          '--about-link-width': aboutLinkMotion.aboutLinkWidth
            ? `${aboutLinkMotion.aboutLinkWidth}px`
            : undefined,
          '--about-link-height': aboutLinkMotion.aboutLinkHeight
            ? `${aboutLinkMotion.aboutLinkHeight}px`
            : undefined,
        }}
      >
        <div className="story-stage">
          <StoryImage
            name="img-3327"
            className="story-image story-image-hero"
            alt="A film photograph of globes behind a wood-and-glass display case"
            fetchPriority="high"
          />
          {started && (
            <StoryImage
              name="about-portrait"
              className="story-image story-image-about"
              alt="Edgar Agunias at a graduation ceremony"
            />
          )}

          <div
            className={`about-copy${isCopyInteractive ? ' is-interactive' : ''}`}
            aria-label="About Me"
            role="region"
            tabIndex={isCopyInteractive ? 0 : -1}
            inert={isHolding}
          >
            {aboutCopy.map((paragraph, index) => (
              <p key={index}>{paragraph}</p>
            ))}
          </div>

          <div className="hero-content" inert={isHolding}>
            <h1>
              <a className="name-link" href="#top">
                Edgar Mikael Agunias
              </a>
            </h1>

            <nav aria-label="Primary navigation">
              {navItems.map((item) => (
                <a className={item.className} href={item.href} key={item.href}>
                  {item.href === '#about' ? (
                    <>
                      <span className="nav-label">{item.label}</span>
                      <span className="nav-comma">,</span>
                    </>
                  ) : (
                    item.label
                  )}
                </a>
              ))}
            </nav>
          </div>

          <p className="photo-credit">
            Photographs by Edgar&nbsp;Agunias&nbsp;·&nbsp;2026
          </p>

          <div className="about-target" aria-hidden="true" />
        </div>

        <AboutPrints started={started} lockup={() => lockupRef.current} onHeld={setIsHolding} />

        <span className="about-anchor" id="about" aria-hidden="true" />
      </div>

      <section className="work-panel" id="work" aria-labelledby="work-heading">
        <div className="work-inner">
          <WorkReel projects={workProjects} Preview={WorkPreview} onIntent={prefetchProject} />
        </div>
      </section>

      <section className={careerNear ? 'career-panel is-near' : 'career-panel'} id="career">
        <div className="career-inner">
          <div className="career-layout">
            <div className="career-resume-column">
              <h2>Resume</h2>
              <a
                className="career-resume-card"
                ref={resumeCardRef}
                href="/documents/edgar-agunias-resume-2027.pdf"
                target="_blank"
                rel="noreferrer"
                aria-label="Open Edgar Agunias resume PDF"
              >
                <img
                  src={resumePicture}
                  alt="Edgar Agunias resume"
                  width={612}
                  height={792}
                  decoding="async"
                />
              </a>
              <div className="career-resume-links">
                <a
                  className="pill-link"
                  href="/documents/edgar-agunias-resume-2027.pdf"
                  download
                >
                  Click to download
                </a>
                <a
                  className="pill-link"
                  href="https://www.linkedin.com/in/edgar-agunias"
                  target="_blank"
                  rel="noreferrer"
                >
                  LinkedIn ↗
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      <PhotoTable />
    </main>
  );
}
