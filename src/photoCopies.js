// Brings the larger copies of a photograph to the page in small pieces, one for
// each frame, so that no frame has to wait for a decode or a large upload.

const AHEAD = 2; // strips under way at once

export const canCarry = () => 'Worker' in window && 'OffscreenCanvas' in window && 'createImageBitmap' in window;

// `onNews` is called when there is something to take.
export function openCourier(onNews) {
  const worker = new Worker(new URL('./photoCopyWorker.js', import.meta.url), { type: 'module' });
  const news = [];
  const tell = (item) => {
    news.push(item);
    onNews();
  };
  const courier = {
    kind: null, // what it is bringing
    busy: false, // pieces are on their way
    fetch(kind, url, longest) {
      courier.kind = kind;
      worker.postMessage({ url: new URL(url, location.href).href, longest });
    },
    // The next piece: { size }, then { y, w, h, pixels } from the top down, then
    // { done }. Or { failed }.
    take() {
      const item = news.shift() ?? null;
      if (item?.pixels) worker.postMessage({});
      if (item?.done || item?.failed) courier.busy = false;
      return item;
    },
    stop() {
      worker.terminate();
      news.length = 0;
      courier.busy = false;
    },
  };
  worker.onmessage = ({ data }) => {
    if (data.size) {
      courier.busy = true;
      for (let i = 0; i < AHEAD; i += 1) worker.postMessage({});
    }
    tell(data);
  };
  worker.onerror = () => tell({ failed: true });
  return courier;
}
