// What every surface with prints on it has: the prints themselves, and what shows while
// one is in the hand. photoTableMotion.js moves them and owns their classes and styles.

// "Click" for a mouse, "tap" for a finger, without knowing which at build time.
export function Press({ capital }) {
  return (
    <>
      <span className="for-mouse">{capital ? 'Click' : 'click'}</span>
      <span className="for-touch">{capital ? 'Tap' : 'tap'}</span>
    </>
  );
}

// The motion code hides a print until its picture is here. `keys` is the id of the text
// that explains the keyboard, `pixels` the size of the file, for the browser.
export function Print({ print, inert, keys, pixels: [width, height], style }) {
  return (
    <li className={`print${print.portrait ? ' is-portrait' : ''}`} inert={inert} style={style}>
      <span className="print-shadow is-contact" />
      <span className="print-shadow is-lifted" />
      <button className="print-card" type="button" aria-label={print.alt} aria-describedby={keys}>
        <span className="print-photo">
          <img alt="" width={width} height={height} draggable={false} decoding="async" />
          <span className="print-full" />
          <span className="print-sheen" />
        </span>
      </button>
    </li>
  );
}

// About gives neither `onPutBack` nor a hint: a tap on the print or Escape puts it back.
export function Hand({ held, onPutBack, caption, children }) {
  return (
    <>
      <div className="table-dim" aria-hidden="true" />
      <div className="table-hand" inert={!held}>
        {onPutBack && (
          <button className="pill-link table-put-back" type="button" onClick={onPutBack}>
            Put back
          </button>
        )}
        {caption}
        {children && (
          <p className="table-hand-hint" aria-hidden="true">
            {children}
          </p>
        )}
      </div>
      <p className="visually-hidden" role="status">
        {held ? 'Picked up. Arrow keys turn the print. Escape puts it back.' : ''}
      </p>
    </>
  );
}
