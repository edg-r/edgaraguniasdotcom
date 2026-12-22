// Fetches one photograph at a time and turns it into plain pixels, away from the
// page's own thread. The pixels leave in strips, only as fast as they are asked
// for, so the page never has more than a few megabytes of them to handle.

const STRIP = 1e6; // pixels in a strip, about four megabytes

let cut = null;

const open = async ({ url, longest }) => {
  cut = null;
  const answer = await fetch(url);
  if (!answer.ok) throw new Error(String(answer.status));
  const picture = await createImageBitmap(await answer.blob());
  const scale = Math.min(1, longest / Math.max(picture.width, picture.height));
  const w = Math.round(picture.width * scale);
  const h = Math.round(picture.height * scale);
  const rows = Math.min(h, Math.max(1, Math.floor(STRIP / w)));
  const page = new OffscreenCanvas(w, rows).getContext('2d', { alpha: false, willReadFrequently: true });
  page.imageSmoothingEnabled = scale < 1;
  page.imageSmoothingQuality = 'high';
  let y = 0;
  cut = () => {
    if (y >= h) {
      picture.close();
      cut = null;
      postMessage({ done: true });
      return;
    }
    const tall = Math.min(rows, h - y);
    page.drawImage(picture, 0, -y, w, h);
    const { data } = page.getImageData(0, 0, w, tall);
    postMessage({ y, w, h: tall, pixels: data }, [data.buffer]);
    y += tall;
  };
  postMessage({ size: [w, h] });
};

onmessage = ({ data }) => {
  if (data.url) open(data).catch(() => postMessage({ failed: true }));
  else cut?.();
};
