import { render } from 'preact';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import './arrange.css';
import { add, change, close, open, placeAt, remove, reorder, SCREENS, screenSize, spot, warnings } from './layout.js';

const API = '/arrange/api/';
const STOPPED = 'Arrange mode has stopped. Open “Arrange Photos” again, then come back to this page. Your changes are still here.';

async function ask(path, options) {
  let response;
  try {
    response = await fetch(API + path, options);
  } catch {
    throw new Error(STOPPED);
  }
  const value = await response.json().catch(() => ({ error: STOPPED }));
  if (!response.ok) throw Object.assign(new Error(value.error), { version: value.version });
  return value;
}
const send = (path, value) => ask(path, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'X-Arrange': '1' },
  body: JSON.stringify(value),
});
const sendPhoto = (file) => ask('photo', {
  method: 'POST',
  headers: { 'Content-Type': 'application/octet-stream', 'X-Arrange': '1', 'X-File-Name': encodeURIComponent(file.name) },
  body: file,
});

const remembered = (key, fallback) => {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
};
const remember = (key, value) => {
  try {
    localStorage.setItem(key, value);
  } catch { /* only a convenience */ }
};

const sameLayout = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const PHONE = { w: 414, h: 780 }; // the drawn phone around its screen

function Frame({ view, previewing, playing, attach }) {
  const room = useRef(null);
  const [zoom, setZoom] = useState(0);
  const { w, h } = SCREENS[view];
  const outer = view === 'tall' ? PHONE : { w, h };
  useLayoutEffect(() => {
    const fit = () => {
      const { clientWidth, clientHeight } = room.current;
      setZoom(Math.max(0.1, Math.min(view === 'tall' ? 1.25 : 2, clientWidth / outer.w, clientHeight / outer.h)));
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(room.current);
    return () => observer.disconnect();
  }, [view]);
  useEffect(() => attach.zoom(zoom), [zoom]);
  return (
    <div className="room" ref={room}>
      <div className={`screen is-${view}`} style={{ width: `${outer.w * zoom}px`, height: `${outer.h * zoom}px` }}>
        <div className="screen-inner" style={{ width: `${outer.w}px`, height: `${outer.h}px`, transform: `scale(${zoom})` }}>
          <iframe
            key={`${view} ${previewing} ${playing}`}
            title={previewing ? 'Preview' : 'The table'}
            src="./stage.html"
            width={w}
            height={h}
          />
        </div>
      </div>
    </div>
  );
}

function Selected({ print, view, isNew, canTurn, position, act, altRef }) {
  const angle = print[view][2];
  return (
    <section className="card" aria-labelledby="selected-heading">
      <h2 id="selected-heading">Selected photo</h2>
      <label className="turn">
        <span>Turn</span>
        <input
          type="range"
          min="-14"
          max="14"
          step="0.5"
          value={angle}
          onInput={(event) => act.angle(Number(event.currentTarget.value))}
        />
        <output>{angle}°</output>
      </label>
      <div className="orders" role="group" aria-label="Place in the pile">
        <button type="button" disabled={position.top} onClick={() => act.order('front')}>To the front</button>
        <button type="button" disabled={position.bottom} onClick={() => act.order('back')}>To the back</button>
        <button type="button" disabled={position.top} onClick={() => act.order('up')}>Up one</button>
        <button type="button" disabled={position.bottom} onClick={() => act.order('down')}>Down one</button>
      </div>
      <label className="alt">
        <span>Description</span>
        <textarea
          ref={altRef}
          rows="3"
          maxLength={300}
          value={print.alt}
          placeholder="A lighthouse on a cliff at sunset"
          aria-describedby="alt-why"
          aria-invalid={!print.alt.trim()}
          onInput={(event) => act.alt(event.currentTarget.value)}
        />
      </label>
      <p className={`note${print.alt.trim() ? '' : ' is-needed'}`} id="alt-why">
        {print.alt.trim() ? '' : 'Needed before you can save. '}
        Read aloud to visitors who can’t see the photo. One plain sentence about what is in it.
      </p>
      <div className="row">
        {isNew && canTurn && <button type="button" onClick={act.quarter}>Rotate picture 90°</button>}
        <button type="button" onClick={act.remove}>Take off the table</button>
      </div>
    </section>
  );
}

function App() {
  const [server, setServer] = useState(null); // what is saved on disk
  const [doc, setDoc] = useState(null);
  const [past, setPast] = useState([]);
  const [future, setFuture] = useState([]);
  const [selected, setSelected] = useState(null);
  const [view, setView] = useState(() => (remembered('arrange-view', 'wide') === 'tall' ? 'tall' : 'wide'));
  const [guide, setGuide] = useState(() => remembered('arrange-guide', 'on') === 'on');
  const [zoom, setZoom] = useState(1);
  const [previewing, setPreviewing] = useState(false);
  const [playing, setPlaying] = useState(0);
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState('');
  const [saved, setSaved] = useState(false);
  const [fresh, setFresh] = useState({}); // photos added since the page opened
  const [revs, setRevs] = useState({}); // how often each was rotated
  const [moving, setMoving] = useState(false);
  const stage = useRef(null);
  const altRef = useRef(null);
  const fileRef = useRef(null);
  const lastEdit = useRef({ key: '', at: 0 });

  // Always the newest values, for handlers called from inside the frame.
  const now = useRef({});
  now.current = { server, doc, past, future, selected, view, previewing, busy };

  const say = (text, kind = 'info') => setMessage(text && { text, kind });
  const takeServer = (state) => {
    setServer(state);
    return state;
  };

  useEffect(() => {
    ask('state').then((state) => {
      takeServer(state);
      setDoc(open(state.layout));
    }, (error) => say(error.message, 'error'));
  }, []);

  const layout = useMemo(() => doc && close(doc), [doc]);
  const dirty = Boolean(layout) && !sameLayout(layout, server.layout);
  const checks = useMemo(() => (doc && !moving ? warnings(doc, view) : null), [doc, view, moving]);
  const lastChecks = useRef([]);
  if (checks) lastChecks.current = checks;

  useLayoutEffect(() => {
    if (!dirty) return undefined;
    const warn = (event) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  // Changes ----------------------------------------------------------------

  // Every step keeps the layout it was made in, so undoing never happens out of sight.
  const mark = (key = '') => {
    const { current } = lastEdit;
    const time = performance.now();
    const joins = key && key === current.key && time - current.at < 900;
    lastEdit.current = { key, at: time };
    if (joins) return;
    const step = { doc: now.current.doc, view: now.current.view };
    setPast((steps) => [...steps.slice(-199), step]);
    setFuture([]);
  };
  const edit = (next, key) => {
    if (next === now.current.doc) return;
    mark(key);
    now.current.doc = next;
    setDoc(next);
    setSaved(false);
  };
  const step = (from, setFrom, setTo) => {
    if (!from.length) return;
    const to = from[from.length - 1];
    const here = { doc: now.current.doc, view: to.view };
    lastEdit.current = { key: '', at: 0 };
    setFrom(from.slice(0, -1));
    setTo((steps) => [...steps, here]);
    now.current.doc = to.doc;
    setDoc(to.doc);
    setView(to.view);
    setSaved(false);
    if (!to.doc.prints.some((print) => print.id === now.current.selected)) setSelected(null);
  };
  const undo = () => step(now.current.past, setPast, setFuture);
  const redo = () => step(now.current.future, setFuture, setPast);

  const chosen = doc?.prints.find((print) => print.id === selected);
  const act = {
    angle: (r) => edit(change(now.current.doc, selected, { [view]: [chosen[view][0], chosen[view][1], r] }), `turn ${selected}`),
    alt: (alt) => edit(change(now.current.doc, selected, { alt }), `alt ${selected}`),
    order: (how) => edit(reorder(now.current.doc, view, selected, how)),
    remove: () => {
      edit(remove(now.current.doc, now.current.selected));
      setSelected(null);
    },
    quarter: async () => {
      if (now.current.busy) return;
      setBusy('Rotating…');
      const id = selected;
      try {
        const { portrait } = await send('turn', { id });
        // The picture itself changed, so its shape changes in every undo step too.
        const reshape = (item) => ({ ...item, doc: change(item.doc, id, { portrait }) });
        setPast((steps) => steps.map(reshape));
        setFuture((steps) => steps.map(reshape));
        setDoc((item) => change(item, id, { portrait }));
        setRevs((all) => ({ ...all, [id]: (all[id] ?? 0) + 1 }));
        setFresh((all) => ({ ...all, [id]: { ...all[id], portrait } }));
      } catch (error) {
        say(error.message, 'error');
      }
      setBusy('');
    },
  };

  const put = (photo, at) => {
    const { doc: current, view: here } = now.current;
    if (current.prints.some((print) => print.id === photo.id)) {
      setSelected(photo.id);
      say('That photo is already on the table.');
      return;
    }
    edit(add(current, photo, here, at));
    setSelected(photo.id);
    const other = here === 'tall' ? 'Desktop' : 'Phone';
    const extra = photo.small ? ' It is a small picture, so it may look soft up close.'
      : photo.trimmed ? ' Prints are 3 by 2, so its edges are trimmed to fit.' : '';
    say(`Added. It is on the ${other} table too, so look there as well.${extra}`);
  };

  const bring = async (jobs, at) => {
    if (now.current.busy) return;
    now.current.busy = 'Adding…';
    setBusy('Adding…');
    const failed = [];
    for (const [i, { name, job }] of jobs.entries()) {
      try {
        const photo = await job();
        setFresh((all) => ({ ...all, [photo.id]: photo }));
        put(photo, at && { x: at.x + i * 24, y: at.y + i * 24 });
      } catch (error) {
        failed.push(`${name}: ${error.message}`);
      }
    }
    if (failed.length) say(failed.join(' '), 'error');
    now.current.busy = '';
    setBusy('');
  };
  const addFiles = (files, at) => bring([...files].map((file) => ({ name: file.name, job: () => sendPhoto(file) })), at);
  const addOffered = (id, at) => {
    const { name } = now.current.server.offered.find((file) => file.id === id);
    return bring([{ name, job: () => send('offer', { id }) }], at);
  };

  const save = async () => {
    const { doc: current, busy: working } = now.current;
    if (!current || working) return;
    const missing = current.prints.find((print) => !print.alt.trim());
    if (missing) {
      setPreviewing(false);
      setSelected(missing.id);
      say('Describe this photo first, then save.', 'error');
      setTimeout(() => altRef.current?.focus(), 0);
      return;
    }
    setBusy('Saving…');
    now.current.busy = 'Saving…';
    try {
      takeServer(await send('save', { layout: close(current), base: now.current.server.version }));
      setSaved(true);
      say(null);
    } catch (error) {
      if (error.version) setServer((state) => ({ ...state, version: error.version }));
      say(error.message, 'error');
    }
    now.current.busy = '';
    setBusy('');
  };

  const goBack = (to, text) => {
    edit(open(to));
    setSelected(null);
    say(text);
  };
  const reset = () => goBack(server.layout, 'Back to your last save. Undo brings your changes back.');
  const earlier = async () => {
    try {
      const { layout: old } = await ask('previous');
      if (old) goBack(old, 'This is the arrangement before your last save. Save to keep it.');
      else say('There is no earlier save yet.');
    } catch (error) {
      say(error.message, 'error');
    }
  };

  const key = (event) => {
    const { selected: id, doc: current, view: here, previewing: showing } = now.current;
    const command = event.metaKey || event.ctrlKey;
    const typing = event.target.closest?.('textarea');
    if (command && event.key.toLowerCase() === 's') {
      event.preventDefault();
      save();
      return;
    }
    if (showing || typing || !current) return;
    if (command && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      if (event.shiftKey) redo();
      else undo();
      return;
    }
    if (command || event.altKey) return;
    if (event.key === 'Escape') setSelected(null);
    const print = current.prints.find((item) => item.id === id);
    if (!print || event.target.closest?.('input')) return;
    const arrow = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (arrow) {
      event.preventDefault();
      const far = event.shiftKey ? 20 : 2;
      const size = screenSize(here, current.size[here]);
      const at = spot(print, here, size);
      edit(change(current, id, { [here]: placeAt(print, here, at.x + arrow[0] * far, at.y + arrow[1] * far, print[here][2], size) }), `nudge ${id}`);
    } else if (event.key === ']' || event.key === '[') {
      edit(reorder(current, here, id, event.key === ']' ? 'up' : 'down'));
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      act.remove();
    }
  };

  // What the frame may call --------------------------------------------------

  const drop = (data, at) => {
    if (now.current.previewing) return;
    const offered = data.getData('text/x-arrange-offered');
    const off = data.getData('text/x-arrange-off');
    if (data.files.length) addFiles(data.files, at);
    else if (offered) addOffered(offered, at);
    else if (off) put(offTable.current.find((photo) => photo.id === off), at);
  };
  const offTable = useRef([]);
  const live = useRef({});
  live.current = { key, drop };
  const show = useRef(null);
  show.current = doc && { doc, view, selected, guide, zoom, revs };
  const desk = useMemo(() => ({
    attach: (handle) => {
      stage.current = handle;
      handle.show(show.current);
    },
    previewing: () => (now.current.previewing ? close(now.current.doc) : null),
    view: () => now.current.view,
    select: setSelected,
    begin: () => {
      lastEdit.current = { key: '', at: 0 };
      mark();
      setMoving(true);
      setSaved(false);
    },
    place: (id, place) => {
      const next = change(now.current.doc, id, { [now.current.view]: place });
      now.current.doc = next;
      setDoc(next);
    },
    end: () => setMoving(false),
    key: (event) => live.current.key(event),
    drop: (data, at) => live.current.drop(data, at),
  }), []);
  window.arrangeDesk = desk;
  useLayoutEffect(() => { if (!previewing) stage.current?.show(show.current); });

  useEffect(() => {
    const onKey = (event) => live.current.key(event);
    const over = (event) => event.preventDefault();
    const onDrop = (event) => {
      event.preventDefault();
      if (event.dataTransfer.files.length) live.current.drop(event.dataTransfer);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('dragover', over);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('dragover', over);
      window.removeEventListener('drop', onDrop);
    };
  }, []);

  const attach = useMemo(() => ({ zoom: setZoom }), []);
  const switchTo = useCallback((to) => {
    stage.current = null;
    setView(to);
    remember('arrange-view', to);
  }, []);

  if (!doc) return <p className="opening" role="status">{message?.text ?? 'Opening the table…'}</p>;

  // Taken off just now, taken off before, or added and then taken off.
  const onTable = new Set(doc.prints.map((print) => print.id));
  const everywhere = new Map([...server.off, ...Object.values(fresh), ...server.layout.prints].map((print) => [print.id, print]));
  for (const { doc: old } of [...past, ...future]) for (const print of old.prints) everywhere.set(print.id, print);
  const off = [...everywhere.values()].filter((print) => !onTable.has(print.id));
  offTable.current = off;
  const offered = server.offered.filter((file) => !everywhere.has(file.id));
  const count = doc.prints.length;
  const pile = view === 'tall' ? doc.tallPile : doc.widePile;
  const flagged = lastChecks.current.filter((item) => onTable.has(item.id));
  const src = (id) => `/images/gallery/${id}-thumb.webp${revs[id] ? `?v=${revs[id]}` : ''}`;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const status = busy || (dirty ? 'Unsaved changes' : saved ? 'Saved on this Mac. Ask Claudia to publish.' : 'No unsaved changes');

  return (
    <div className="desk">
      <header>
        <h1>Arrange photos</h1>
        <div className="switch" role="group" aria-label="Layout">
          {[['wide', 'Desktop'], ['tall', 'Phone']].map(([id, name]) => (
            <button type="button" key={id} aria-pressed={view === id} onClick={() => switchTo(id)}>{name}</button>
          ))}
        </div>
        <p className={`status${dirty && !busy ? ' is-dirty' : ''}`} role="status">{status}</p>
        <button
          type="button"
          aria-pressed={previewing}
          onClick={() => {
            stage.current = null;
            setPreviewing(!previewing);
          }}
        >
          {previewing ? 'Stop preview' : 'Preview'}
        </button>
        <button type="button" className="is-main" disabled={!dirty || Boolean(busy)} onClick={save}>Save</button>
      </header>

      <main>
        <Frame view={view} previewing={previewing} playing={previewing ? playing : 0} attach={attach} />
        <div className="tools">
          {previewing ? (
            <>
              <button type="button" onClick={() => setPlaying(playing + 1)}>Play again</button>
              <p className="note">
                {still
                  ? 'This Mac is set to reduce motion, so the photos do not fall.'
                  : 'This is how it opens for visitors. Moving photos here changes nothing.'}
              </p>
            </>
          ) : (
            <>
              <button type="button" disabled={!past.length} onClick={undo}>Undo</button>
              <button type="button" disabled={!future.length} onClick={redo}>Redo</button>
              <label className="check">
                <input
                  type="checkbox"
                  checked={guide}
                  onChange={(event) => {
                    setGuide(event.currentTarget.checked);
                    remember('arrange-guide', event.currentTarget.checked ? 'on' : 'off');
                  }}
                />
                Center guide
              </label>
              <span className="gap" />
              <button type="button" disabled={!dirty} onClick={reset}>Back to last save</button>
              {server.hasPrevious && <button type="button" onClick={earlier}>Earlier save</button>}
            </>
          )}
        </div>
      </main>

      <aside inert={previewing}>
        {message && (
          <div className={`message is-${message.kind}`} role={message.kind === 'error' ? 'alert' : 'status'}>
            <p>{message.text}</p>
            <button type="button" aria-label="Dismiss" onClick={() => say(null)}>×</button>
          </div>
        )}
        {chosen ? (
          <Selected
            print={chosen}
            view={view}
            isNew={!server.layout.prints.some((print) => print.id === chosen.id)}
            canTurn={Boolean(fresh[chosen.id]?.canTurn)}
            position={{ top: pile[pile.length - 1] === chosen.id, bottom: pile[0] === chosen.id }}
            act={act}
            altRef={altRef}
          />
        ) : (
          <section className="card">
            <h2>{view === 'tall' ? 'Phone' : 'Desktop'} layout</h2>
            <p className="note">Drag a photo to move it. Click one to turn it, change its place in the pile, or take it off. The two layouts are arranged separately but share the same photos.</p>
            <p className="note">Arrow keys nudge the selected photo. Hold Shift to go further.</p>
            <label className="turn">
              <span>Size of all</span>
              <input
                type="range"
                min="40"
                max="100"
                value={doc.size[view]}
                onInput={(event) => edit({ ...now.current.doc, size: { ...now.current.doc.size, [view]: Number(event.currentTarget.value) } }, `size ${view}`)}
              />
              <output>{doc.size[view]}%</output>
            </label>
          </section>
        )}

        {(flagged.length > 0 || count < 8 || count > 60) && (
          <section className="card" aria-labelledby="checks-heading">
            <h2 id="checks-heading">Worth a look</h2>
            {count < 8 && <p className="note">Only {count} on the table. It looks best with at least 8.</p>}
            {count > 60 && <p className="note">{count} on the table. Past 60 it gets slow and crowded.</p>}
            <ul className="checks">
              {flagged.map(({ id, text }) => (
                <li key={id}>
                  <button type="button" onClick={() => setSelected(id)}>
                    <img src={src(id)} alt="" />
                    <span>{text}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="card tray" aria-labelledby="tray-heading">
          <h2 id="tray-heading">Off the table</h2>
          {off.length + offered.length > 0 && (
            <ul>
              {off.map((photo) => (
                <li key={photo.id}>
                  <button
                    type="button"
                    draggable
                    disabled={Boolean(busy)}
                    aria-label={`Add ${photo.alt || 'photo'}`}
                    title="Click to add, or drag it onto the table"
                    onDragStart={(event) => event.dataTransfer.setData('text/x-arrange-off', photo.id)}
                    onClick={() => put(photo)}
                  >
                    <img src={src(photo.id)} alt="" draggable={false} />
                  </button>
                </li>
              ))}
              {offered.map((file) => (
                <li key={file.id}>
                  <button
                    type="button"
                    draggable
                    disabled={Boolean(busy)}
                    aria-label={`Add ${file.name}`}
                    title="Click to add, or drag it onto the table"
                    onDragStart={(event) => event.dataTransfer.setData('text/x-arrange-offered', file.id)}
                    onClick={() => addOffered(file.id)}
                  >
                    <img src={`${API}peek?id=${file.id}`} alt="" loading="lazy" draggable={false} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <button type="button" className="choose" disabled={Boolean(busy)} onClick={() => fileRef.current.click()}>Choose photos…</button>
          <input
            ref={fileRef}
            type="file"
            hidden
            multiple
            accept=".jpg,.jpeg,.png,.heic,.heif,.webp,image/*"
            onChange={(event) => {
              const files = [...event.currentTarget.files];
              event.currentTarget.value = '';
              if (files.length) addFiles(files);
            }}
          />
          <p className="note">Or drag photos here from Finder. The site gets a smaller copy without location or camera details. Your originals are never changed.</p>
        </section>
      </aside>
    </div>
  );
}

render(<App />, document.getElementById('arrange'));
