// Fetches the thumbnails of the photo table: the ones that fall first as soon as the
// visitor is heading this way, the rest once the table is near. A request that fails
// is tried twice more. A print whose picture never comes stays off the table, and
// gets another round when the visitor returns or the connection does.

const FIRST = 12;
const TRIES = 3;
const HEAD_START = 4000; // longest the rest wait for the first ones, ms: they would share the line

// `images` are the pictures of the plain prints, in the order of `layout.prints`.
// `addressOf` says where the file of each is.
export function openThumbs(layout, images, addressOf = (id) => `/images/gallery/${id}-thumb.webp`) {
  let stopped = false;
  const ended = new AbortController();
  const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
  const thumbs = new Map(layout.prints.map(({ id }, i) => [id, { image: images[i], priority: 'low', coming: null, request: null, failed: false }]));

  const download = async (address, thumb) => {
    for (let attempt = 0; attempt < TRIES && !stopped; attempt += 1) {
      const request = new AbortController();
      let pause = attempt ? 700 : 250;
      thumb.request = request;
      try {
        const answer = await fetch(attempt ? `${address}?retry=${attempt}` : address, { priority: thumb.priority, signal: request.signal });
        thumb.request = null;
        if (answer.ok) {
          const blob = await answer.blob();
          if (stopped || await show(thumb, blob)) return blob;
        }
        pause = Math.max(pause, Math.min(5, Number(answer.headers.get('Retry-After')) || 0) * 1000);
      } catch {
        if (request.signal.aborted) { // only to ask again sooner: see `hurry`
          attempt -= 1;
          continue;
        }
        // No connection, or it broke off.
      }
      // At odd moments, so that many failures at once do not all come back at once.
      if (attempt < TRIES - 1) await wait(pause * (1 + Math.random()));
    }
    return null;
  };

  // One that is still waiting its turn behind other files is asked for again, ahead of them.
  const hurry = (thumb) => {
    if (thumb.priority === 'high') return;
    thumb.priority = 'high';
    thumb.request?.abort();
  };

  // Resolves once the plain print has its picture, or to false if the file is no picture.
  const show = ({ image }, blob) => new Promise((resolve) => {
    const address = URL.createObjectURL(blob);
    const done = (isGood) => {
      URL.revokeObjectURL(address);
      resolve(isGood);
    };
    image.addEventListener('load', () => done(true), { once: true, signal: ended.signal });
    image.addEventListener('error', () => done(false), { once: true, signal: ended.signal });
    image.src = address;
  });

  // Hidden, the button of a print without a picture is out of reach of the keyboard too.
  const hide = ({ image }, isHidden) => {
    image.closest('.print').style.visibility = isHidden ? 'hidden' : '';
  };
  for (const thumb of thumbs.values()) hide(thumb, true);

  const get = (id) => {
    const thumb = thumbs.get(id);
    thumb.coming ??= download(addressOf(id), thumb).then((blob) => {
      thumb.failed = !blob;
      if (!stopped) hide(thumb, !blob);
      return blob;
    });
    return thumb.coming;
  };

  // The bottom of the pile falls first. Portrait screens have their own pile.
  const first = () => {
    const tall = layout.tallPile && window.matchMedia('(max-aspect-ratio: 1/1)').matches;
    const order = tall ? layout.tallPile : layout.prints.map(({ id }) => id);
    return order.slice(0, FIRST);
  };

  let rest = null;
  return {
    start() {
      for (const id of first()) get(id);
    },
    // Every thumbnail is on its way once this resolves.
    all() {
      rest ??= Promise.race([
        Promise.all(first().map((id) => {
          hurry(thumbs.get(id));
          return get(id);
        })),
        wait(HEAD_START),
      ]).then(() => {
        for (const id of thumbs.keys()) if (!stopped) get(id);
      });
      return rest;
    },
    // Resolves to the file, or to null if it could not be had.
    async get(id) {
      if (!thumbs.get(id).coming) await rest;
      return get(id);
    },
    again(id) {
      Object.assign(thumbs.get(id), { coming: null, priority: 'high' });
      return get(id);
    },
    // The file is there but could not be drawn.
    spoil(id) {
      thumbs.get(id).failed = true;
      hide(thumbs.get(id), true);
    },
    // Another round for every picture that could not be had.
    retry() {
      for (const [id, thumb] of thumbs) if (thumb.failed) this.again(id);
    },
    dispose() {
      stopped = true;
      ended.abort();
      for (const { request } of thumbs.values()) request?.abort();
    },
  };
}
